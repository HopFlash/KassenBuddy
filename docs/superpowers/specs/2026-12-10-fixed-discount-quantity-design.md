# Fixed-Amount Discount Quantity Design

## Goal

Allow a fixed-euro discount to apply once per unit, so a €3 discount can be
applied to two bottles for a total €6 discount. Percentage discounts remain
single cart-wide discounts.

## Behavior

- Fixed-amount discount rows expose the existing decrement control and a
  quantity-increment control.
- Increasing or decreasing a fixed-amount discount quantity updates the
  discount total by the configured amount per unit.
- Selecting the same fixed-amount quick discount again increases its quantity,
  just like the increment control. Selecting a different fixed amount replaces
  the active discount with one unit.
- The total discount is capped at the cart subtotal; the payable total cannot
  become negative.
- The cart count badge represents sale items only and does not count discount
  units.
- Percentage discounts remain non-quantity-adjustable and retain their current
  one-time cart-wide calculation.
- Checkout transaction line totals and unit prices reconcile with the capped
  discount total.

## Implementation and verification

- Keep discount products synthetic and preserve the existing one-active-quick-
  discount replacement behavior.
- Permit incrementing only valid fixed-amount discount items in the cart store;
  show the increment control for those items in the POS.
- Add focused Vitest coverage for amount-discount increment/decrement,
  subtotal capping, cart count, percentage behavior, and checkout line totals.
- Run the focused cart tests and `pnpm check`.
