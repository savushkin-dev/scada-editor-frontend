import { NextRequest } from 'next/server';
import { afterEach, beforeEach, it, expect, vi } from 'vitest';
import { PUT } from '@/app/api/editor/projects/[projectId]/image/route';
import {
  fetchProjectSettings,
  saveProjectSetting,
} from '@/core/project/settings/projectSettingsApi';
import { readPinsFromSettings } from '@/core/project/scenes/pinnedScenes';
import { pinnedInstances } from '@/modules/monitor/ui/RustPinnedScenes';

const gateway = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv('RUST_GATEWAY_URL', 'https://gateway.test');
  vi.stubGlobal('fetch', gateway.mockReset());
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function put(image: unknown, origin = 'https://ui.test') {
  return PUT(
    new NextRequest('https://ui.test/api/editor/projects/7/image', {
      method: 'PUT',
      headers: { origin, cookie: 'rust_access_token=test', 'Content-Type': 'application/json' },
      body: JSON.stringify({ image }),
    }),
    { params: Promise.resolve({ projectId: '7' }) },
  );
}
it('передаёт настройки проекта по сессии Rust', async () => {
  const image = { pinnedScenes: [8, 3], unknown: true };
  gateway.mockResolvedValueOnce(Response.json({ image }));
  expect(await (await put(image)).json()).toEqual({ image });
  expect(gateway.mock.calls[0][0]).toBe('https://gateway.test/api/v1/editor/projects/7/image');
  const options = gateway.mock.calls[0][1]!;
  expect(options.method).toBe('PUT');
  expect(JSON.parse(String(options.body))).toEqual({ image });
  expect(new Headers(options.headers).get('authorization')).toBe('Bearer test');
});
it('ограничивает размер в байтах и отклоняет чужой origin и массив', async () => {
  expect((await put({ key: 'я'.repeat(8192) })).status).toBe(400);
  expect((await put([])).status).toBe(400);
  expect((await put({}, 'https://other.test')).status).toBe(403);
  expect(gateway).not.toHaveBeenCalled();
});
it('сохраняет другие поля свежего image и не считает 404 локальным режимом', async () => {
  gateway
    .mockResolvedValueOnce(Response.json({ items: [{ id: 7, image: { extra: 1 } }] }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }));
  await expect(saveProjectSetting(7, 'pinnedScenes', [8, 3], true)).rejects.toThrow(
    'Проект не найден',
  );
  expect(JSON.parse(String(gateway.mock.calls[1][1]?.body))).toEqual({
    image: { extra: 1, pinnedScenes: [8, 3] },
  });
});
it('не перезаписывает отсутствующий image и читает старый список Java', async () => {
  gateway.mockResolvedValueOnce(Response.json({ items: [{ id: 7 }] }));
  await expect(saveProjectSetting(7, 'pinnedScenes', [], true)).rejects.toThrow();
  expect(gateway).toHaveBeenCalledTimes(1);
  gateway.mockResolvedValueOnce(Response.json([{ id: 7, image: '{"pinnedScenes":{"ids":[8]}}' }]));
  const legacy = await fetchProjectSettings(7);
  expect(readPinsFromSettings(legacy, () => undefined).pins[0].id).toBe(8);
});
it('выводит только экземпляры выпуска в порядке общих закреплений', () => {
  const scenes = [
    { scene: 8, id: '8' },
    { scene: 3, id: '3?a=1' },
    { scene: 3, id: '3?a=2' },
  ].map((s) => ({ ...s, name: s.id, args: {} }));
  expect(pinnedInstances({ pinnedScenes: [3, 42, 3, 8] }, scenes).map((s) => s.id)).toEqual([
    '3?a=1',
    '3?a=2',
    '8',
  ]);
  expect(pinnedInstances({}, scenes)).toEqual([]);
});
