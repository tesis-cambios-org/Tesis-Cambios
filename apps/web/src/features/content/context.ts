import { createContext, useContext } from 'react';
import type { z } from 'zod';
import type { publishedContentSchema } from '@el-flaco/contracts';
export const PublishedContentContext = createContext<{
  items: z.infer<typeof publishedContentSchema>['items'];
  error?: string;
  reload: () => void;
}>({ items: [], reload: () => undefined });
export const usePublishedContent = () => useContext(PublishedContentContext);
