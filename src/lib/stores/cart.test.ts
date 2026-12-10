import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from '$lib/types';

const db = vi.hoisted(() => {
	const state = { transactions: [] as unknown[] };
	return {
		state,
		saveTransaction: vi.fn(async (transaction: unknown) => {
			state.transactions.push(transaction);
		}),
		getSettings: vi.fn(async () => ({
			adminPin: '1234',
			currency: 'EUR',
			shopName: 'KassenBuddy',
			quickDiscountPercents: [5, 10, 20] as [number, number, number],
			drinkQuotaCounter: 10,
			checkoutLayout: 'compact' as const
		})),
		saveSettings: vi.fn(async () => {}),
		getProduct: vi.fn(async () => ({
			id: 'soda',
			name: 'Soda',
			price: 1,
			purchasePrice: 0,
			category: 'Softdrinks',
			imageBlob: null,
			active: true,
			sortOrder: 0,
			createdAt: 1,
			stock: 5
		})),
		saveProduct: vi.fn(async () => {
			throw new Error('stock write failed');
		}),
		commitCheckout: vi.fn(async (..._args: unknown[]) => {
			throw new Error('checkout write failed');
		})
	};
});

vi.mock('$lib/db', () => db);

import { cart } from './cart.svelte';

const product: Product = {
	id: 'soda',
	name: 'Soda',
	price: 1,
	purchasePrice: 0,
	category: 'Softdrinks',
	imageBlob: null,
	active: true,
	sortOrder: 0,
	createdAt: 1,
	stock: 5
};

describe('cart checkout', () => {
	beforeEach(() => {
		cart.clear();
		db.state.transactions.length = 0;
		vi.clearAllMocks();
	});

	it('multiplies a fixed discount by its quantity', () => {
		cart.add({ ...product, price: 10 });
		expect(cart.addFixedAmountDiscount(3)).toBe(true);
		const discount = cart.items.find((item) => cart.isDiscountItem(item));
		if (!discount) throw new Error('discount item missing');

		cart.increment(discount.product.id);

		expect(discount.quantity).toBe(2);
		expect(cart.discountTotal).toBe(-6);
		expect(cart.total).toBe(4);
		expect(cart.canIncrement(discount)).toBe(true);
	});

	it('increments the fixed discount when the same amount is selected again', () => {
		cart.add({ ...product, price: 10 });
		expect(cart.addFixedAmountDiscount(3)).toBe(true);
		expect(cart.addFixedAmountDiscount(3)).toBe(true);

		const discounts = cart.items.filter((item) => cart.isDiscountItem(item));
		expect(discounts).toHaveLength(1);
		expect(discounts[0].quantity).toBe(2);
		expect(cart.discountTotal).toBe(-6);
		expect(cart.total).toBe(4);
	});

	it('replaces an existing discount when a different amount is selected', () => {
		cart.add({ ...product, price: 10 });
		cart.addFixedAmountDiscount(3);
		cart.addFixedAmountDiscount(3);
		cart.addFixedAmountDiscount(2);

		const discounts = cart.items.filter((item) => cart.isDiscountItem(item));
		expect(discounts).toHaveLength(1);
		expect(discounts[0].quantity).toBe(1);
		expect(cart.discountTotal).toBe(-2);
	});

	it('caps fixed discount quantity at the subtotal and decrements it', () => {
		cart.add({ ...product, price: 4 });
		expect(cart.addFixedAmountDiscount(3)).toBe(true);
		const discount = cart.items.find((item) => cart.isDiscountItem(item));
		if (!discount) throw new Error('discount item missing');

		cart.increment(discount.product.id);
		expect(cart.discountTotal).toBe(-4);
		expect(cart.total).toBe(0);

		cart.decrement(discount.product.id);
		expect(discount.quantity).toBe(1);
		expect(cart.discountTotal).toBe(-3);
	});

	it('keeps percentage discounts single and excludes discounts from the sale count', () => {
		cart.add({ ...product, price: 10 });
		cart.add({ ...product, price: 10 });
		expect(cart.addPercentageDiscount(10)).toBe(true);
		const discount = cart.items.find((item) => cart.isDiscountItem(item));
		if (!discount) throw new Error('discount item missing');

		cart.increment(discount.product.id);

		expect(cart.count).toBe(2);
		expect(cart.canIncrement(discount)).toBe(false);
		expect(discount.quantity).toBe(1);
		expect(cart.discountTotal).toBe(-2);
	});

	it('writes the fixed discount quantity as a reconciled checkout line', async () => {
		cart.add({ ...product, price: 10 });
		expect(cart.addFixedAmountDiscount(3)).toBe(true);
		const discount = cart.items.find((item) => cart.isDiscountItem(item));
		if (!discount) throw new Error('discount item missing');
		cart.increment(discount.product.id);

		await expect(cart.checkout(4)).rejects.toThrow('checkout write failed');

		const [checkout] = db.commitCheckout.mock.calls[0] ?? [];
		expect(checkout).toMatchObject({
			total: 4,
			items: expect.arrayContaining([
				expect.objectContaining({ price: -3, quantity: 2, subtotal: -6 })
			])
		});
	});

	it('does not persist a partial sale when checkout persistence fails', async () => {
		cart.add(product);

		await expect(cart.checkout(1)).rejects.toThrow('checkout write failed');

		expect(db.commitCheckout).toHaveBeenCalledOnce();
		expect(db.state.transactions).toHaveLength(0);
		expect(cart.items).toHaveLength(1);
	});
});
