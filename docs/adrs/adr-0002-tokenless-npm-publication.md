# ADR-0002: Require tokenless npm publication

- Status: Accepted
- Date: 2026-12-01
- Task: #25; parent Story: Plasius-LTD/plasius-ltd-site#2571; Feature: #1597

## Context

The owner requires every repository to publish without a stored npm publishing credential. An optional historical bootstrap route still violates that requirement after the registry package exists.

## Decision

Remove credential-backed publication and its inputs. Reuse Schema's hosted OIDC publisher with isolated empty npm configuration, exact current-main fences and the existing sealed artifact/provenance checks. Preserve this package's builds, APIs, tests, release preparation and quality gates. No new registration exception applies.

## Consequences

All normal releases remain main `cd.yml` / production. Reject missing OIDC rather than falling back. Verify a real repository release before completion, as specified by the [design](../design/tokenless-npm-publication.md). Rollback holds publication; it never restores a token.
