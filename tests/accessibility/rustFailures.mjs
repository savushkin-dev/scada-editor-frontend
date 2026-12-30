import assert from 'node:assert/strict';
export function failureFixture(root, count) {
  if (count > 2) return { failures: [] };
  const component = root.children[0].component;
  const componentId = '12/' + component.key;
  const time = { firstAt: '2026-12-28T08:00:00Z', lastAt: '2026-12-28T09:00:05Z' };
  return {
    failures: [
      {
        ...time,
        componentId,
        component: component.name,
        kind: 'reaction',
        id: componentId + '#' + component.reactions[0].key,
        name: 'P1.Status',
        reason: 'exception',
        count: 339 + count,
        message: 'Ошибка выполнения · неверное значение режима',
      },
      {
        ...time,
        componentId: '12/root',
        component: root.name,
        kind: 'action',
        id: '12/root#' + root.actions[0].key,
        name: 'Установить',
        reason: 'writeRejected',
        count: 5,
        message: 'Нет подтверждения',
      },
      {
        ...time,
        kind: 'formula',
        name: 'P1.Сумма',
        id: 'P1.Сумма',
        reason: 'timeout',
        count: 1,
        message: 'Истекло время',
      },
    ],
  };
}
export async function verifyFailures(page) {
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('Сбои скриптов').click();
  const dialog = page.getByRole('dialog', { name: 'Сбои скриптов' });
  await dialog.getByText('340').waitFor();
  await button('Подробности · Сброс').click();
  await dialog.getByText('Ошибка выполнения · неверное значение режима').waitFor();
  await dialog.getByText(/Первый сбой/).waitFor();
  if (process.env.SCADA_FAILURE_SCREENSHOT)
    await page.screenshot({ path: process.env.SCADA_FAILURE_SCREENSHOT });
  await dialog.getByText('Сброс', { exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Реакция' });
  await editor.locator('.cm-content').waitFor();
  assert.equal(await editor.getByRole('textbox', { name: 'Имя скрипта' }).inputValue(), 'Сброс');
  await button('Отмена').click();
  await dialog.getByText('Установить', { exact: true }).click();
  await page.getByRole('dialog', { name: 'Действие' }).locator('.cm-content').waitFor();
  await button('Отмена').click();
  await button('Обновить').click();
  await dialog.getByText('341').waitFor();
  await button('Обновить').click();
  await dialog.getByText(/сбоев не было/).waitFor();
  await dialog.getByRole('button', { name: 'Закрыть', exact: true }).last().click();
}
