const url = new URL('./page.html', import.meta.url).href;

export default {
  url,
  steps: [
    { name: 'pagina', run: async ({ page }) => { await page.getByText('Evento 1', { exact: false }).first().waitFor(); } },
    { name: 'filtri', run: async ({ page, mark }) => {
      await page.getByRole('button', { name: 'Filtri' }).click();
      await mark(page.locator('.menu'), 'G1', { note: 'Il menu copre la pagina', verify: () => page.locator('.menu').isVisible() });
    } },
    { name: 'filtri ancora aperti', run: async () => {} },
  ],
};
