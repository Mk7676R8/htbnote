import { ghGetFile, jsonResponse, verifyAdmin, type Env } from './_auth';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!verifyAdmin(request, env)) {
    return jsonResponse({ error: '密碼錯誤或未設定 ADMIN_PASSWORD' }, 401);
  }

  try {
    const [indexFile, configFile, promosFile] = await Promise.all([
      ghGetFile(env, 'data/cms-index.json'),
      ghGetFile(env, 'data/cms-config.json'),
      ghGetFile(env, 'data/promos.json'),
    ]);

    const posts = indexFile ? JSON.parse(indexFile.text) : [];
    const config = configFile ? JSON.parse(configFile.text) : {};
    const promos = promosFile ? JSON.parse(promosFile.text) : [];

    return jsonResponse({
      posts,
      config,
      promos,
      repo: env.GITHUB_REPO || 'Mk7676R8/htbnote',
    });
  } catch (err: any) {
    return jsonResponse({ error: err?.message || '讀取 CMS 狀態失敗' }, 500);
  }
};
