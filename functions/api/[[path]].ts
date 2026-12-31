import { failure } from '../_lib/handler.ts';

// 未定義の API を SPA の index.html にフォールバックさせない。
export const onRequest: PagesFunction = () => failure(404);
