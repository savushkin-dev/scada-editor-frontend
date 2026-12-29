import assert from 'node:assert/strict';
export async function chooseFrame(page, label, name) {
  await page.getByRole('combobox', { name: label, exact: true }).click();
  await page.getByRole('option', { name, exact: true }).click();
}
export async function verifyChildFrame(page) {
  await page.getByText('Настройки корня схемы', { exact: true }).click();
  await page.getByRole('tab', { name: 'Состояния', exact: true }).click();
  await page.getByRole('button', { name: 'Кадры компонента · 0', exact: true }).click();
  await page.getByRole('textbox', { name: 'Имя кадра' }).fill('Пуск');
  await page.getByRole('button', { name: 'Добавить кадр', exact: true }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Закрыть', exact: true })
    .last()
    .click();
  await chooseFrame(page, 'Кадр компонента', 'Базовый рисунок');
  await chooseFrame(page, 'Кадр компонента', 'Пуск');
  if (process.env.SCADA_PANEL_SCREENSHOT)
    await page.screenshot({ path: process.env.SCADA_PANEL_SCREENSHOT, animations: 'disabled' });
}
export async function verifyFrames(page) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('Кадры корня схемы · 0').click();
  const field = page.getByRole('textbox', { name: 'Имя кадра' });
  await field.fill('Стоп');
  await button('Добавить кадр').click();
  await button('Переименовать').click();
  await field.fill('Авария');
  await button('Применить').click();
  await chooseFrame(page, 'Начальный кадр', 'Авария');
  const close = () =>
    page.getByRole('dialog').getByRole('button', { name: 'Закрыть', exact: true }).last().click();
  await close();
  const caption = page.getByRole('textbox', { name: 'Надпись', exact: true });
  const toggle = page.getByRole('switch', { name: 'Править все состояния', exact: true });
  assert.equal(await toggle.getAttribute('aria-checked'), 'false');
  await toggle.click();
  const base = 'Насос';
  await caption.fill(base);
  await caption.press('Tab');
  await chooseFrame(page, 'Кадр корня', 'Базовый рисунок');
  assert.equal(await caption.inputValue(), base);
  await chooseFrame(page, 'Кадр корня', 'Авария');
  assert.equal(await caption.inputValue(), base);
  if (process.env.SCADA_ALL_STATES_SCREENSHOT)
    await page.screenshot({
      path: process.env.SCADA_ALL_STATES_SCREENSHOT,
      animations: 'disabled',
    });
  await toggle.click();
  await caption.fill('Авария');
  await caption.press('Tab');
  await chooseFrame(page, 'Кадр корня', 'Базовый рисунок');
  assert.equal(await caption.inputValue(), base);
  await chooseFrame(page, 'Кадр корня', 'Авария');
  assert.equal(await caption.inputValue(), 'Авария');
}
