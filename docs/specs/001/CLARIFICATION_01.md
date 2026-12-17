# Clarification 01: The real catalog arrives in spec 001

| Spec | Plan | Checklist | Status |
| --- | --- | --- | --- |
| [SPEC.md](SPEC.md) | [PLAN.md](PLAN.md) | [CHECKLIST.md](CHECKLIST.md) | `In progress` |

The spec kept placeholder products until spec 004. The owner supplied the real products and photos during Phase 6, so they replaced the placeholders there. This records that scope change. Its changes are already in Phase 6 (commit `10afaf7`).

## Changes

### Catalog

- [x] The seed holds the owner's 6 products (names, Spanish descriptions, prices, stock) instead of placeholders.
- [x] Each photo is cropped square around the product and saved as a 960 × 960 JPEG named by slug, with its metadata (including location) removed.
- [x] The featured description renders with `lang="es"`, so screen readers read it in Spanish.
- [x] Swagger examples show a real product.

### Stock states

- [x] Handmade stock is small, so the owner set the states: sold out is 0, low is 1 or 2, normal is 3 or more. The placeholders' "12 or more" state is dropped.
- [x] The seed test checks that the catalog has a normal, a low and a sold-out product.

### Documents

- [x] `SPEC.md`: "Real product list and photos" removed from Out of scope; the Data, Images and Out of scope sections describe the real catalog.
- [x] `PLAN.md` Phase 6, `DECISIONS.md` (Images) and `README.md` describe the real catalog.
