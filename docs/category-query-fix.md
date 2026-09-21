# Category query failure: diagnosis and fix

The local authenticated `/admin/categories` request reproduced this development log:

```text
getCategories failed {
  code: '42501',
  message: 'permission denied for table notes',
  details: null,
  hint: 'Grant the required privileges to the current role with: GRANT SELECT ON public.notes TO authenticated;'
}
```

The hint was NOT followed: broadening notes grants would expose protected metadata.

## Failing application query

```ts
supabase
  .from("categories")
  .select("id,name,slug,description,notes(count)")
  .eq("notes.published", true)
  .order("name");
```

## Progressive read-only probes

| Select                                                                                    | Outcome                                             |
| ----------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `id,name,slug,description,created_at`                                                     | 200, 17 categories                                  |
| `id,name,slug,description,notes(count)` + published filter                                | 42501: permission denied for table notes            |
| `id,name,slug,description,notes(id)` + published filter                                   | 200, 17 categories                                  |
| `id,name,slug,description,notes(id.count())`                                              | PGRST123: Use of aggregate functions is not allowed |
| Separate notes HEAD query selecting `id` with exact count, category and published filters | 200, valid count                                    |
| Published note `id,original_price,discounted_price`                                       | 200                                                 |
| Direct public `pdf_path` selection                                                        | 42501, correctly denied                             |

The failing part is the embedded `notes(count)` relation. Its whole-row count behavior conflicts with the intentional column-level notes SELECT grants after migration 004. The categories table itself remains healthy. Pricing fields are readable; protected PDF metadata must stay protected. No preview field is selected by this query.

## Fix

`src/lib/notes.ts` now selects the minimal category columns and gets exact published-note counts using explicit permitted `notes.id` HEAD queries per category. This retains counts without downloading private metadata, counting drafts, or truncating totals at the API row limit. A regression test covers a count of 2,500. Counts run in parallel and are cached per React request; the tradeoff is one additional small HEAD request per category.

The catch block logs code/message/details/hint only in development, with generic UI errors retained. No RLS, grants, storage policies, service-role credentials, authentication code, or migration was changed for this fix.

After the change, the active local server recorded successful authenticated loads of `/admin/categories`, `/admin/notes/new`, and `/admin/notes/5/edit`, including successful existing admin save requests initiated from the user's browser. The prior category exceptions stopped. Public category routes and unauthenticated admin protection are covered by the existing browser suite; database/RLS tests continue to verify draft hiding and private PDF protection.

The earlier `refresh_token_not_found` messages were a separate stale-session issue. This task intentionally changes only the category application query, not the authentication/session configuration.

Files for this fix: `src/lib/notes.ts`, `tests/categories.test.mjs`, `package.json` (test command), and this diagnostic report. **No SQL is needed for the category fix.** The separate upload-limit feature has its own new migration 005, which has not been applied remotely.
