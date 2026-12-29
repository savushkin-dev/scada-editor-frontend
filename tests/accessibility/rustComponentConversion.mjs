export async function verifyConversion(page) {
  const panel = page.getByRole('complementary', { name: 'Свойства' });
  const button = (name) => panel.getByRole('button', { name, exact: true });
  await button('Создать компонент').click();
  await button('Создать компонент').waitFor({ state: 'hidden' });
  for (const name of ['Войти в компонент', 'Разобрать компонент', 'Сохранить в палитру'])
    await button(name).waitFor({ state: 'hidden' });
  const stage = page.locator('.konvajs-content').first();
  const menu = async (name) => {
    await stage.click({ position: { x: 550, y: 326 }, button: 'right' });
    await page.getByRole('button', { name, exact: true }).click();
  };
  await menu('Сохранить в палитру');
  const modal = page.getByRole('dialog', { name: 'Сохранить в палитру' });
  await modal.getByLabel('Имя шаблона').fill('Сигнал аварии');
  await modal.getByLabel('Группа').fill('Индикация');
  await modal.getByRole('button', { name: 'Создать шаблон' }).click();
  await page.getByText('Шаблон добавлен в палитру').first().waitFor();
  await menu('Разобрать компонент');
  await button('Создать компонент').waitFor();
}
