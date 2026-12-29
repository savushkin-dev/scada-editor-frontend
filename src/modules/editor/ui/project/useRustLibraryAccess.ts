import { useQuery } from '@tanstack/react-query';
import { useSessionUserStore } from '@/core/access';
import { fetchRustLibraryAccess } from '../../api/rustTemplates';

export function useRustLibraryAccess(enabled = true) {
  const login = useSessionUserStore((state) => state.login);
  return useQuery({
    queryKey: ['rust-editor-library-access', login],
    queryFn: fetchRustLibraryAccess,
    enabled: enabled && Boolean(login),
    retry: false,
    staleTime: 60_000,
  }).data;
}
