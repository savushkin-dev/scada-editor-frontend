import assert from 'node:assert/strict';
export async function verifyGroup(page, stage) {
  const panel = page.getByRole('complementary', { name: 'Свойства' });
  const button = (name) => panel.getByRole('button', { name, exact: true });
  const enter = button('Войти в группу');
  const exit = button('Выйти из группы · Esc');
  const field = (name) => panel.getByLabel(name, { exact: true });
  await page.getByText('Прямоугольник', { exact: true }).first().click();
  await stage.click({ position: { x: 310, y: 300 } });
  const coordinate = async () => Number(await field('X').inputValue());
  const before = await coordinate();
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('ArrowRight');
  assert.equal(await coordinate(), before);
  await page.keyboard.up('ArrowRight');
  assert.equal(await coordinate(), before + 40);
  await page.keyboard.press('Control+z');
  assert.equal(await coordinate(), before);
  await page.keyboard.press('Shift+ArrowLeft');
  assert.equal(await coordinate(), before - 1);
  await page.keyboard.press('Control+z');
  assert.equal(await coordinate(), before);
  await stage.click({ position: { x: 550, y: 326 }, modifiers: ['Shift'] });
  await page.getByText('Выбрано фигур — 2').waitFor();
  await field('Порядок слоя').fill('3');
  await field('Порядок слоя').press('Tab');
  assert.equal(await field('Порядок слоя').inputValue(), '3');
  if (process.env.SCADA_BATCH_SCREENSHOT) {
    await page.getByText('Шаблон добавлен в палитру').first().waitFor({ state: 'hidden' });
    await page.mouse.move(10, 10);
    await page.screenshot({ path: process.env.SCADA_BATCH_SCREENSHOT, animations: 'disabled' });
  }
  await page.keyboard.press('Control+z');
  const toolbar = page.locator('[data-canvas-overlay="top"]');
  const group = toolbar.getByRole('button', { name: 'Сгруппировать (Ctrl+G)', exact: true });
  await group.click();
  await enter.waitFor();
  await toolbar
    .getByRole('button', { name: 'Разгруппировать (Ctrl+Shift+G)', exact: true })
    .click();
  await page.getByText('Выбрано фигур — 2').waitFor();
  await group.click();
  await enter.waitFor();
  const position = { x: 355, y: 330 };
  await stage.dblclick({ position });
  await exit.waitFor();
  await toolbar
    .getByRole('button', { name: 'Разгруппировать (Ctrl+Shift+G)', exact: true })
    .click();
  await page.getByText('Выбрано фигур — 2').waitFor();
  await group.click();
  await stage.dblclick({ position });
  await exit.waitFor();
  await stage.click({ position });
  await page.locator('[data-highlight="parent"]').waitFor({ state: 'attached' });
  await page.locator('[data-highlight="selected"]').waitFor({ state: 'attached' });
  if (process.env.SCADA_GROUP_SCREENSHOT) {
    await page.getByText('Шаблон добавлен в палитру').first().waitFor({ state: 'hidden' });
    await page.screenshot({ path: process.env.SCADA_GROUP_SCREENSHOT, animations: 'disabled' });
  }
  const x = Number(await field('X').inputValue());
  const w = Number(await field('Ширина').inputValue());
  const drag = async (p, dx, dy) => {
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x + dx, p.y + dy, { steps: 5 });
    await page.mouse.up();
  };
  const origin = await stage.boundingBox();
  await drag({ x: origin.x + position.x, y: origin.y + position.y }, 40, 0);
  assert.ok(Number(await field('X').inputValue()) > x);
  const handle = await page.locator('[data-handle="size"]').boundingBox();
  await drag({ x: handle.x + 5, y: handle.y + 5 }, 20, 0);
  assert.ok(Number(await field('Ширина').inputValue()) > w);
  await page.keyboard.press('Control+a');
  await page.getByText('Выбрано фигур — 2').waitFor();
  assert.equal(await page.locator('[data-highlight="selected"]').count(), 2);
  await page.keyboard.press('Escape');
  await exit.waitFor({ state: 'hidden' });
  await enter.waitFor();
  await button('Создать компонент').click();
  const placement = button('Расположение и иерархия');
  if ((await placement.getAttribute('aria-expanded')) === 'false') await placement.click();
  const source = page.locator('[data-highlight="selected"][data-rust-contour="group"]');
  const beforeMove = await source.boundingBox();
  await panel.getByRole('button', { name: /^Родитель компонента/ }).click();
  await page.locator('[data-picker-option]').filter({ hasText: 'Привод' }).click();
  const target = page.locator('[data-placement-target]');
  await target.waitFor({ state: 'attached' });
  assert.deepEqual(await source.boundingBox(), beforeMove);
  await button('Добавить внутрь').waitFor();
  await button('Отмена').click();
  await target.waitFor({ state: 'detached' });
  assert.deepEqual(await source.boundingBox(), beforeMove);
  await placement.click();
  const picker = panel.getByRole('button', { name: /^Фигура рисунка/ });
  const highlight = page.locator('[data-highlight="drawing"]');
  const choosePart = async (i) => {
    await picker.click();
    await page.locator('[data-picker-option]').nth(i).click();
    await highlight.waitFor({ state: 'attached' });
    return highlight.evaluate((el) => el.getScreenCTM().e);
  };
  assert.equal(await field('Показывать фигуру').count(), 0);
  const first = await choosePart(0);
  const textSection = button('Текст');
  const scroll = panel.locator('[data-rust-properties-scroll]');
  const top = (el) => el.evaluate((e) => e.getBoundingClientRect().top);
  assert.ok((await top(button('Внешний вид'))) < (await top(textSection)));
  assert.ok((await top(textSection)) < (await top(button('Геометрия компонента'))));
  await textSection.click();
  const second = await choosePart(1);
  assert.notEqual(first, second);
  assert.equal(await textSection.getAttribute('aria-expanded'), 'false');
  await textSection.click();
  const tabs = panel.getByRole('tablist', { name: 'Вкладки панели свойств' });
  await scroll.evaluate((el) => (el.scrollTop = 0));
  const initial = await top(tabs);
  await scroll.evaluate((el) => (el.scrollTop = el.scrollHeight));
  assert.equal(await top(tabs), initial);
  await scroll.evaluate((el) => (el.scrollTop = 0));
  const slider = panel.getByRole('slider', { name: 'Регулятор непрозрачности' });
  assert.equal(await slider.inputValue(), '100');
  assert.equal(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
  assert.ok(
    (await top(panel.getByText('Показывать фигуру', { exact: true }))) < page.viewportSize().height,
  );
  if (process.env.SCADA_VISUAL_SCREENSHOT) {
    await page.getByText('Шаблон добавлен в палитру').first().waitFor({ state: 'hidden' });
    await page.mouse.move(10, 10);
    await page.screenshot({ path: process.env.SCADA_VISUAL_SCREENSHOT, animations: 'disabled' });
  }
  assert.equal(
    await page.locator('[data-highlight="selected"][data-rust-contour="group"]').count(),
    1,
  );
  if (process.env.SCADA_DRAWING_SCREENSHOT) {
    await picker.scrollIntoViewIfNeeded();
    await page.mouse.move(10, 10);
    await page.screenshot({ path: process.env.SCADA_DRAWING_SCREENSHOT, animations: 'disabled' });
  }
  await panel.getByRole('tab', { name: 'Состояния', exact: true }).click();
  await highlight.waitFor({ state: 'detached' });
  await page.keyboard.press('Control+z');
  await stage.click({ position: { x: 395, y: 330 } });
  await enter.waitFor();
}
