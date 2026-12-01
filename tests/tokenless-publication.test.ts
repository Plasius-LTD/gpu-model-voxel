import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(new URL("../.github/workflows/cd.yml", import.meta.url), "utf8");
const sha = "a".repeat(40);
function stepBody(name: string): string {
  const step = workflow.split("      - name: " + name + "\n")[1]?.split("\n      - name:")[0];
  const body = step?.split("        run: |\n")[1];
  expect(body, "Required release step: " + name).toBeTruthy();
  return body!.split("\n").map(line => line.replace(/^ {10}/u, "")).join("\n");
}

describe("tokenless repository publication", () => {
  it("has no stored npm credential or registration fallback", () => {
    expect(workflow).not.toMatch(/NPM_TOKEN|NPM_BOOTSTRAP|NODE_AUTH_TOKEN|_authToken|registry-url:|first_publication|bootstrap_first_publish/u);
    expect(readFileSync(new URL("../.npmrc", import.meta.url), "utf8")).not.toMatch(/_auth|password|username|token/iu);
    expect(workflow).toContain("Publish package through npm OIDC");
  });

  it("keeps builds outside the production OIDC publisher", () => {
    const build = workflow.split("\n  validate_and_pack:\n")[1]?.split("\n  publish:\n")[0];
    expect(build).toBeTruthy();
    expect(build).not.toMatch(/environment: production|id-token: write|secrets\.(?:NPM|RELEASE_PREP)/u);
    expect(workflow).toMatch(/publish:\n\s+if: inputs.phase == 'publish'\n\s+needs: validate_and_pack\n\s+runs-on: ubuntu-latest\n\s+environment: production/u);
    expect(workflow.split("\n  publish:\n")[1]).toContain("id-token: write");
    expect(workflow).toContain("Wait for successful exact-SHA main CI");
    expect(workflow).toContain("Verify immutable publication bundle");
    expect(workflow).toContain("npm install --global npm@11.6.2 --ignore-scripts");
  });

  for (const [fetch, publish, remote, status, published] of [
    ["0", "0", sha, 0, true], ["0", "17", sha, 17, true],
    ["1", "0", sha, 1, false], ["0", "0", "b".repeat(40), 1, false],
  ] as const) {
    it("enforces current-main and propagates failure: " + [fetch, publish, remote].join("/"), () => {
      const revalidate = stepBody("Revalidate exact main immediately before npm publication");
      const publishBody = stepBody("Publish package through npm OIDC");
      const directory = mkdtempSync(join(tmpdir(), "tokenless-release-test-"));
      const marker = join(directory, "published");
      const mocks = [
        'git() { if [ "$1" = fetch ]; then return "$FETCH_STATUS"; elif [ "$1" = rev-parse ]; then printf "%s" "$REMOTE_SHA"; else return 99; fi; }',
        'npm() {',
        '  [ "$1" = publish ] && [ "$2" = ./sealed.tgz ] && [ "$3" = --ignore-scripts ] || return 98',
        '  [ "$NPM_CONFIG_USERCONFIG" != "$NPM_CONFIG_GLOBALCONFIG" ] || return 97',
        '  [ -f "$NPM_CONFIG_USERCONFIG" ] && [ ! -s "$NPM_CONFIG_USERCONFIG" ] || return 96',
        '  [ -f "$NPM_CONFIG_GLOBALCONFIG" ] && [ ! -s "$NPM_CONFIG_GLOBALCONFIG" ] || return 95',
        '  command npm --version >/dev/null || return 94',
        '  printf "%s" "$*" > "$PUBLISH_MARKER"',
        '  return "$PUBLISH_STATUS"',
        '}',
      ].join("\n");
      try {
        const result = spawnSync("bash", ["-c", mocks + "\n" + revalidate + "\n" + publishBody], {
          encoding: "utf8",
          env: {
            PATH: process.env.PATH, EXPECTED_SHA: sha, REMOTE_SHA: remote,
            FETCH_STATUS: fetch, PUBLISH_STATUS: publish, RUNNER_TEMP: directory,
            ACTIONS_ID_TOKEN_REQUEST_URL: "https://synthetic.invalid/oidc",
            ACTIONS_ID_TOKEN_REQUEST_TOKEN: "synthetic-request",
            TARBALL: "sealed.tgz", DIST_TAG: "latest", PUBLISH_MARKER: marker,
          },
        });
        expect(result.status, result.stderr).toBe(status);
        expect(existsSync(marker)).toBe(published);
        if (published) {
          expect(readFileSync(marker, "utf8")).toBe("publish ./sealed.tgz --ignore-scripts --access public --provenance --registry https://registry.npmjs.org --tag latest");
        }
        expect(readdirSync(directory).filter(name => name !== "published")).toEqual([]);
        expect(result.stdout + result.stderr).not.toContain("synthetic-request");
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    });
  }

  for (const missing of ["ACTIONS_ID_TOKEN_REQUEST_URL", "ACTIONS_ID_TOKEN_REQUEST_TOKEN"]) {
    it("refuses to publish without " + missing, () => {
      const env: Record<string, string | undefined> = {
        PATH: process.env.PATH,
        ACTIONS_ID_TOKEN_REQUEST_URL: "https://synthetic.invalid/oidc",
        ACTIONS_ID_TOKEN_REQUEST_TOKEN: "synthetic-request",
      };
      delete env[missing];
      const result = spawnSync("bash", ["-c", 'npm() { echo "unexpected publish"; return 99; };\n' + stepBody("Publish package through npm OIDC")], { encoding: "utf8", env });
      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("OIDC is unavailable");
      expect(result.stderr).not.toContain("synthetic-request");
    });
  }
});
