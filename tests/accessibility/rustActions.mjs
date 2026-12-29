import assert from 'node:assert/strict';
export function actionResponse(req, res) {
  const { pathname, searchParams: q } = new URL(req.url, 'http://localhost');
  res.setHeader('content-type', 'application/json');
  const row = (id, projectId, target) => ({
    id,
    projectId,
    ts: new Date(Date.now() - id * 60000).toISOString(),
    username: 'ivan',
    component: 'Насос',
    kind: 'ACTION',
    target,
    tags: [],
    outcome: 'OK',
  });
  if (pathname === '/api/v1/runtime/projects/27/actions') {
    res.statusCode = 409;
    return res.end('{}');
  }
  if (pathname === '/api/v1/runtime/projects/28/actions')
    return res.end(JSON.stringify({ entries: [row(4, undefined, 'Остановить')] }));
  if (pathname !== '/api/v1/runtime/actions') {
    res.statusCode = 404;
    return res.end('{}');
  }
  const page =
    q.get('projectId') === '27'
      ? { entries: [row(5, 27, 'История насоса')] }
      : q.get('after') === 'page+2&'
        ? { entries: [row(3, 91, 'Закрыть клапан')] }
        : { entries: [row(1, 27, 'Пуск'), row(2, 28, 'Сброс')], next: 'page+2&' };
  res.end(JSON.stringify(page));
}
export async function verifyActions(context, origin, fixtures) {
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const auth = '/api/v1/auth/me';
  const admin = fixtures.get(auth);
  const projects = '/api/v1/editor/projects';
  const original = fixtures.get(projects);
  fixtures.set(projects, {
    items: [original.items[0], { ...original.items[0], id: 28, name: 'Линия розлива' }],
  });
  try {
    const show = () => page.getByRole('button', { name: 'Показать', exact: true }).click();
    const picker = page.getByRole('combobox').first();
    await page.goto(origin + '/actions');
    await picker.getByText('Все проекты').waitFor();
    await show();
    await page.getByRole('button', { name: 'Показать ещё' }).click();
    await page.getByRole('cell', { name: '#91' }).waitFor();
    assert.deepEqual(await page.locator('tbody tr td:nth-child(3)').allTextContents(), [
      'Тестовый проект',
      'Линия розлива',
      '#91',
    ]);
    if (process.env.SCADA_ACTION_SCREENSHOT)
      await page.screenshot({ path: process.env.SCADA_ACTION_SCREENSHOT });
    await picker.click();
    await page.getByRole('option', { name: 'Тестовый проект' }).click();
    await show();
    await page.getByRole('cell', { name: 'История насоса' }).waitFor();
    assert.equal(await page.locator('tbody tr').count(), 1);
    fixtures.set(auth, { ...admin, admin: false });
    await page.goto(origin + '/actions?projectId=28');
    await picker.getByText('Линия розлива').waitFor();
    await picker.click();
    assert.equal(await page.getByRole('option', { name: 'Все проекты' }).count(), 0);
    await page.keyboard.press('Escape');
    await show();
    await page.getByRole('cell', { name: 'Остановить' }).waitFor();
  } finally {
    fixtures.set(auth, admin);
    fixtures.set(projects, original);
    await page.close();
  }
}
