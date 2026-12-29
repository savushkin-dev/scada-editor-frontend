import { rustMutationAllowed } from '@/server/auth/rustAuthRoutes';
import { requestWithRustSession, rustSessionResponse } from '@/server/auth/rustSession';
import { fetchRust } from '@/server/proxy/rustGateway';
import { PROJECT_IMAGE_MAX_BYTES } from '@/shared/contracts/rust/constants';
import { NextRequest, NextResponse } from 'next/server';
import { protectedRoute } from '@/server/auth/protected';
import {
  badPath,
  EDITOR_BACKEND_URL,
  parseId,
  passThrough,
} from '@/server/proxy/editorHistoryProxy';

/**
 * Запись `image` проекта: `PUT /api/editor/projects/{projectId}/image {image}` → `{image}`
 * (docs/contract/2026-09-30-project-image-contract.md). Непрозрачный JSON — сейчас там общие
 * закреплённые схемы. Читается он не здесь, а в списке проектов (`/api/editor/projects`).
 * Статус бэкенда — как есть: 404/405 значит «бэк ещё не умеет», и клиент остаётся на localStorage.
 */
export const PUT = protectedRoute(
  async (req: NextRequest, { token, params }) => {
    const projectId = parseId(params.projectId);
    if (projectId === null) return badPath('Идентификатор проекта должен быть целым числом');
    const body = (await req.json().catch(() => null)) as { image?: unknown } | null;
    const image = body?.image;
    if (typeof image !== 'object' || image === null || Array.isArray(image)) {
      return NextResponse.json({ message: 'image должен быть объектом' }, { status: 400 });
    }
    const response = await fetch(`${EDITOR_BACKEND_URL}/api/editor/projects/${projectId}/image`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ image }),
    });
    return passThrough(response);
  },
  async (req, { params }) => {
    if (!rustMutationAllowed(req))
      return NextResponse.json({ message: 'Запрос с другого сайта запрещён' }, { status: 403 });
    const id = (await params).projectId;
    if (typeof id !== 'string' || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)))
      return badPath('Неверный проект');
    const data = await req.json().catch(() => null);
    const image = data?.image;
    if (!image || typeof image !== 'object' || Array.isArray(image))
      return badPath('Настройки рабочего места должны быть объектом');
    if (new TextEncoder().encode(JSON.stringify(image)).length > PROJECT_IMAGE_MAX_BYTES)
      return badPath('Настройки рабочего места превышают 16 КБ');
    const session = await requestWithRustSession(req, (token) =>
      fetchRust(`/editor/projects/${id}/image`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ image }),
      }),
    );
    return rustSessionResponse(req, session);
  },
);
