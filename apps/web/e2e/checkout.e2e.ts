import { expect, test, type Page } from '@playwright/test';

type Product = { name: string; stock: number };

/** The product with the most units left, so a run never finds it sold out. */
async function roomiestProduct(page: Page): Promise<Product> {
  const response = await page.request.get('/api/v1/products');
  expect(response.ok()).toBe(true);
  const products = (await response.json()) as Product[];
  return products.reduce((most, product) => (product.stock > most.stock ? product : most));
}

/** Opens the shop with `product` featured: the first product is featured, any other is picked from the list. */
async function feature(page: Page, product: Product) {
  await page.goto('/');
  const heading = page.getByRole('heading', { level: 2, name: product.name, exact: true });
  await expect(page.getByRole('heading', { name: 'More from the workshop' })).toBeVisible();
  if (!(await heading.isVisible())) {
    await page.getByRole('button', { name: product.name }).click();
  }
  await expect(heading).toBeVisible();
}

async function payWith(page: Page, cardNumber: string) {
  await page.getByRole('button', { name: 'Pay with credit card' }).click();

  await page.getByLabel('Card number').fill(cardNumber);
  const year = String((new Date().getFullYear() + 2) % 100).padStart(2, '0');
  await page.getByLabel('Expiry').fill(`12${year}`);
  await page.getByLabel('CVC').fill('123');
  await page.getByLabel('Name on card').fill('Ana Rojas');
  await page.getByRole('button', { name: 'Continue to delivery' }).click();

  await page.getByLabel('Full name').fill('Ana Rojas');
  await page.getByLabel('Email').fill('smoke.test@example.com');
  await page.getByLabel('Mobile').fill('3001234567');
  await page.getByLabel('Address').fill('Carrera 7 # 45-12');
  await page.getByLabel('City').fill('Medellín');
  await page.getByLabel('Department').selectOption('Antioquia');
  await page.getByRole('button', { name: 'Continue to summary' }).click();

  await page.getByRole('checkbox', { name: /end-user policy/ }).check();
  await page.getByRole('checkbox', { name: /personal data/ }).check();
  await page.getByRole('button', { name: /^Pay \$/ }).click();
}

test.describe('purchase on an iPhone SE screen', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('a declined card ends at "Card declined" and goes back to the shop', async ({ page }) => {
    const product = await roomiestProduct(page);
    await feature(page, product);
    await payWith(page, '4111111111111111');

    await expect(page.getByText('Card declined.', { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await page.getByRole('button', { name: 'Back to the shop' }).click();
    await expect(page.getByRole('button', { name: 'Pay with credit card' })).toBeVisible();
  });

  test('an approved card ends at "Payment approved" with the order number', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Each approval takes a unit; one browser is enough.');
    const product = await roomiestProduct(page);
    await feature(page, product);
    await payWith(page, '4242424242424242');

    await expect(page.getByText('Payment approved.', { exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(/^YUNO-[A-Z0-9]{8}$/)).toBeVisible();
    await page.getByRole('button', { name: 'Back to the shop' }).click();
    await expect(page.getByRole('heading', { level: 2, name: product.name })).toBeVisible();
  });
});

for (const viewport of [
  { width: 320, height: 568 },
  { width: 1280, height: 800 },
]) {
  test.describe(`at ${viewport.width} × ${viewport.height}`, () => {
    test.use({ viewport });

    test('nothing scrolls sideways on the product page or in the checkout', async ({ page }) => {
      const sideways = () =>
        page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Pay with credit card' })).toBeVisible();
      expect(await sideways()).toBeLessThanOrEqual(0);

      await page.getByRole('button', { name: 'Pay with credit card' }).click();
      await expect(page.getByLabel('Card number')).toBeVisible();
      expect(await sideways()).toBeLessThanOrEqual(0);
    });
  });
}
