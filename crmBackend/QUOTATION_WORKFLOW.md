# Quotation workflow operations

Quotation creation and workflow mutations require MongoDB transactions; restricted-role quotation reads use snapshot read concern. Deploy only after verifying that the target supports both features on a replica set or sharded cluster and after isolated transaction and concurrency tests pass. Restricted-role operations increment the assigned lead's internal version key with timestamps disabled; they do not change lead business fields. A read reflects assignment at its snapshot time, so an already completed response cannot be revoked after a reassignment.

## Migration preparation

Do not run the migration or a production backup without separate explicit authorization. Before any migration, identify the exact target database, obtain and verify a restorable backup, and review external approval records with the business owner. Reconcile verified evidence manually; never infer that an undocumented quotation was not approved. The script stops when it finds approval evidence in records missing workflow fields.

With separate authorization, run `node src/migrateQuotationWorkflow.js` as a dry run against the explicitly verified target. Review candidate counts and sample IDs. The apply mode additionally requires `--apply --backup-confirmed --external-approval-reviewed`. These flags are operator attestations, not proof of backup or review. After an authorized apply, inspect remaining counts and representative records; rerun against an isolated database to verify idempotence. Document a rollback using the verified backup and account for writes made after that backup.

## Approval-history capacity

Approval entries remain embedded and are never removed by the workflow. To avoid approaching MongoDB's document-size limit, approval stops when the current document and new entry are estimated to exceed 14 MiB. Administrators must investigate such a failure; do not truncate approval evidence. A future approved archival design may move history to a dedicated append-only collection using atomic transactional writes.

## Isolated tests

Set `TEST_MONGOD_BIN` to a compatible `mongod.exe` and run `node --test test/quotation-workflow.test.js`. The test helper creates a temporary replica set on localhost. Run mocked tests separately with `node --test test/quotation.test.js`. Successful mocked tests do not establish transaction safety.
