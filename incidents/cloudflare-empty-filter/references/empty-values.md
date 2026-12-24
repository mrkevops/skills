# What each tool does with an empty filter

Checked on 2026-12-24. **Docs** means the linked official page says it. **Tested** means the page
does not say it, or says less, and it was observed in that exact version, with no real database or
cluster. Behavior changes between versions: compare with the one the project uses. If a tool or a
case is not here, read its official documentation before stating anything.

## Reading a parameter

| Where | Missing | No value (`?x` or `?x=`) | Source |
|---|---|---|---|
| Go `url.Values.Get` | `""` | `""`, so it cannot tell them apart. `Has` can | Docs: [net/url](https://pkg.go.dev/net/url#Values.Get) |
| JavaScript `URLSearchParams.get` | `null` | `""`, which is falsy | Docs for missing: [Node.js](https://nodejs.org/api/url.html). `?x` tested in Node.js 26.13.1 |

## Databases and ORMs

| Tool | Empty filter | Source |
|---|---|---|
| SQL `DELETE` with no `WHERE` | Deletes every row | Docs: [PostgreSQL](https://www.postgresql.org/docs/current/sql-delete.html). MySQL is the same unless [safe updates](https://dev.mysql.com/doc/refman/8.4/en/mysql-tips.html) is on |
| PostgreSQL `x = ANY(list)` | An empty list matches nothing, so `NOT (x = ANY(list))` and `x <> ALL(list)` match **every row** | Docs: [array comparisons](https://www.postgresql.org/docs/current/functions-comparisons.html) |
| Prisma `deleteMany` | `undefined` **drops that condition**. If it was the only one, deletes everything. The preview feature `strictUndefinedChecks` makes it an error. `in: []` and `""` match nothing extra; **`notIn: []`, `in: undefined` and `startsWith: ""` match everything** (tested, 7.10.1) | Docs for `undefined`: [null and undefined](https://www.prisma.io/docs/orm/prisma-client/special-fields-and-types/null-and-undefined) (v7) |
| Prisma `delete` (one record) | `{ id: undefined }` and `{}`: error, deletes nothing | Tested, 7.10.1 |
| MongoDB `deleteMany` | `{}` deletes every document | Docs: [deleteMany](https://www.mongodb.com/docs/manual/reference/method/db.collection.deleteMany/) |
| MongoDB Node.js driver | `{ x: undefined }` is sent as `null` by default. With `ignoreUndefined: true` the field is **dropped**, which can leave `{}` | Docs: [undefined values](https://www.mongodb.com/docs/drivers/node/current/data-formats/bson/undefined-values/) |
| Mongoose `deleteMany` | `{ x: undefined }` reaches the driver as is, so the row above applies (tested, 9.13.6). With `strictQuery: true`, a field that is not in the schema is **silently removed**. `strictQuery` is `false` by default since version 7. `requireFilter: true` rejects `{}`, but let `{ x: undefined }` through (tested, 9.13.6) | Docs: [strictQuery](https://mongoosejs.com/docs/guide.html#strictQuery), [requireFilter](https://mongoosejs.com/docs/api/query.html) |
| Sequelize `destroy` | No `where`, or `where: undefined`: error. `{ x: undefined }`: error. **`where: {}` deletes everything** | Tested, 6.37.8 |
| TypeORM `delete` | `{}`, `[]` and `undefined`: error. `{ x: undefined }`: error in 1.x by default, but `invalidWhereValuesBehavior` can set it to be ignored. In 0.3.31 the delete removed nothing, while **`find` ignored the filter and returned everything** | Docs for 1.x: [null and undefined](https://typeorm.io/docs/data-source/null-and-undefined-handling/). Tested, 1.1.4 and 0.3.31 |
| Knex `del` | `undefined` in `where`: error. **`where({})` or no `where` deletes everything**. `whereIn(x, [])` matches nothing | Docs for `undefined`: [query builder](https://knexjs.org/guide/query-builder.html). Rest tested, 3.3.0 |
| Drizzle `delete` | No `where` deletes everything. **`where(undefined)` and `where(and(undefined))` too**. `inArray(x, [])` matches nothing | Docs for no `where`: [delete](https://orm.drizzle.team/docs/delete). Rest tested, 0.45.4 |
| Supabase JS `delete` | `.eq(x, undefined)` sends the text `undefined`, which does not widen the filter. With no filter it sends a `DELETE` for the whole table; what the server does then depends on its configuration | Tested up to the request sent, postgrest-js 2.121.0 |
| Django | `Model.objects.all().delete()` deletes everything. A `QuerySet` that only gets `.filter()` inside an `if` is the optional filter pattern | Docs: [deleting objects](https://docs.djangoproject.com/en/5.2/topics/db/queries/#deleting-objects) (5.2) |
| SQLAlchemy `in_([])` | Matches nothing. The opposite, a "not in" with an empty list, matches everything | Docs: [empty IN](https://docs.sqlalchemy.org/en/20/core/operators.html) (2.0) |
| Laravel | `DB::table(...)->delete()` with no `where` deletes everything. `when($value, ...)` **skips the filter** if the value is falsy | Docs: [queries](https://laravel.com/docs/12.x/queries) (12.x) |
| GORM | Delete with no conditions: `ErrMissingWhereClause`, unless `AllowGlobalUpdate` is on. A struct used as a condition **ignores its zero-value fields** (`""`, `0`, `false`), which can widen a filter with several fields | Docs: [delete](https://gorm.io/docs/delete.html), [query](https://gorm.io/docs/query.html) |

## Shell and files

| Command | Empty value | Source |
|---|---|---|
| `rm -rf "$DIR/"*` | Becomes `/*` | Docs: [ShellCheck SC2115](https://www.shellcheck.net/wiki/SC2115) |
| `${DIR:?}` | Stops the script if `DIR` is unset **or empty**. `${DIR?}`, without the colon, lets an empty value through | Docs: [Bash manual](https://www.gnu.org/software/bash/manual/html_node/Shell-Parameter-Expansion.html) |
| `rsync --delete` | Deletes at the destination what is not at the source. With an empty source folder, everything (tested). `--max-delete=NUM` limits it | Docs: [rsync](https://download.samba.org/pub/rsync/rsync.1) |

`set -u` stops on an **unset** variable, not on an empty one.

## Cloud and Kubernetes

| Command | Empty prefix or selector | Source |
|---|---|---|
| `aws s3 rm s3://bucket/$PREFIX --recursive` | Becomes the bucket root: deletes all its contents. Has `--dryrun` | Docs: [s3 rm](https://docs.aws.amazon.com/cli/latest/reference/s3/rm.html) |
| `aws s3 sync --delete` | Deletes at the destination what is not at the source | Docs: [s3 sync](https://docs.aws.amazon.com/cli/latest/reference/s3/sync.html) |
| boto3 `bucket.objects` | With no filter, the collection includes every object | Docs: [objects](https://docs.aws.amazon.com/boto3/latest/reference/services/s3/bucket/objects.html) |
| S3 lifecycle rule | An empty filter applies to every object in the bucket | Docs: [filters](https://docs.aws.amazon.com/AmazonS3/latest/userguide/intro-lifecycle-filters.html) |
| `gcloud storage rm --recursive gs://bucket` | Deletes the contents **and the bucket** | Docs: [storage rm](https://docs.cloud.google.com/sdk/gcloud/reference/storage/rm) |
| `az storage blob delete-batch` | `--pattern` is optional. The page does not say what happens without it: do not state it as a fact. Has `--dryrun` | Docs: [storage blob](https://learn.microsoft.com/cli/azure/storage/blob) |
| `kubectl delete pods -l "$SEL"` | With `""`, kubectl refuses. The danger is a script that falls back to `--all` | Tested, 1.32.3, against a local fake server. Docs for `--all`: [delete](https://kubernetes.io/docs/reference/kubectl/generated/kubectl_delete/) |
| Kubernetes API `LabelSelector` | An **empty** selector matches every object; a null one matches none. Matters in controllers and operators | Docs: [LabelSelector](https://kubernetes.io/docs/reference/kubernetes-api/definitions/label-selector-v1-meta/) |
| `terraform destroy` | With no `-target`, destroys everything in the configuration. `prevent_destroy` rejects it, but not if the resource's block is removed | Docs: [destroy](https://developer.hashicorp.com/terraform/cli/commands/destroy), [lifecycle](https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle) |
