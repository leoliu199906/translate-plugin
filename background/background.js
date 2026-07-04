// ──────────────────────────────────────────────
// 扇贝单词 API v3 集成
// 基于 apiv3.shanbay.com（扇贝官方内部 API）
// 认证方式：cookie auth_token（credentials: include）
// ──────────────────────────────────────────────

const API_V3 = 'https://apiv3.shanbay.com';

// ──────────────────────────────────────────────
// 通用带超时的 fetch 封装
// ──────────────────────────────────────────────
async function fetchWithTimeout(url, options = {}, timeoutMs = 5000) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timeoutId);
    return resp;
  } catch (e) {
    clearTimeout(timeoutId);
    throw e;
  }
}

// ──────────────────────────────────────────────
// 扇贝查词 v3：获取单词信息
// GET /abc/words/senses?vocabulary_content={word}
// ──────────────────────────────────────────────
async function shanbayLookup(word) {
  const url = `${API_V3}/abc/words/senses?vocabulary_content=${encodeURIComponent(word)}`;
  try {
    const resp = await fetchWithTimeout(url, { credentials: 'include' });

    if (resp.status === 401) {
      throw new Error('NOT_LOGGED_IN');
    }
    if (!resp.ok) {
      throw new Error(`HTTP_${resp.status}`);
    }

    const data = await resp.json();
    console.log('[shanbay] lookup result:', JSON.stringify(data).substring(0, 300));

    if (data && data.id) {
      return data;
    }
    throw new Error('WORD_NOT_FOUND');
  } catch (e) {
    if (e.name === 'AbortError') {
      console.error('[shanbay] lookup timeout:', word);
      throw new Error('TIMEOUT');
    }
    if (e instanceof TypeError) {
      console.error('[shanbay] lookup network error:', word, e.message);
      throw new Error('NETWORK_ERROR');
    }
    throw e;
  }
}

// ──────────────────────────────────────────────
// 检查单词是否已在生词本
// GET /wordscollection/words_check?vocab_ids={id}
// ──────────────────────────────────────────────
async function shanbayCheckAdded(wordId) {
  const url = `${API_V3}/wordscollection/words_check?vocab_ids=${wordId}`;
  try {
    const resp = await fetchWithTimeout(url, { credentials: 'include' });

    if (!resp.ok) {
      throw new Error(`HTTP_${resp.status}`);
    }

    const data = await resp.json();
    console.log('[shanbay] checkAdded result:', JSON.stringify(data).substring(0, 200));

    if (data?.data?.objects?.[0]?.exists) {
      return true;
    }
    return false;
  } catch (e) {
    if (e.name === 'AbortError') {
      console.error('[shanbay] checkAdded timeout:', wordId);
      throw new Error('TIMEOUT');
    }
    if (e instanceof TypeError) {
      console.error('[shanbay] checkAdded network error:', wordId, e.message);
      throw new Error('NETWORK_ERROR');
    }
    throw e;
  }
}

// ──────────────────────────────────────────────
// 扇贝加词 v3：将单词加入生词本
// POST /news/words
// ──────────────────────────────────────────────
async function shanbayAddWord(wordId, word) {
  const url = `${API_V3}/news/words`;
  try {
    const resp = await fetchWithTimeout(url, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        vocab_id: wordId,
        summary: word,
        article_id: '',
        business_id: 2,
        paragraph_id: '',
        sentence_id: '',
        source_content: '',
        source_name: '',
      }),
    });

    if (resp.status === 401) {
      throw new Error('NOT_LOGGED_IN');
    }
    if (!resp.ok) {
      throw new Error(`HTTP_${resp.status}`);
    }

    const data = await resp.json();
    console.log('[shanbay] addWord result:', JSON.stringify(data).substring(0, 300));

    if (data.msg === 'success') {
      return true;
    }
    throw new Error(data.msg || 'ADD_FAILED');
  } catch (e) {
    if (e.name === 'AbortError') {
      console.error('[shanbay] addWord timeout:', word);
      throw new Error('TIMEOUT');
    }
    if (e instanceof TypeError) {
      console.error('[shanbay] addWord network error:', word, e.message);
      throw new Error('NETWORK_ERROR');
    }
    throw e;
  }
}

// ──────────────────────────────────────────────
// 消息监听：处理来自 content script / popup 的请求
// ──────────────────────────────────────────────
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  console.log('[shanbay] onMessage:', msg.type, 'from:', sender.tab ? sender.tab.url : 'popup');

  if (msg.type === 'ADD_TO_SHANBAY') {
    console.log('[shanbay] ADD_TO_SHANBAY word:', msg.word);
    handleAddWord(msg.word)
      .then(result => {
        console.log('[shanbay] ADD_TO_SHANBAY result:', JSON.stringify(result));
        sendResponse(result);
      })
      .catch(err => {
        console.error('[shanbay] ADD_TO_SHANBAY error:', err);
        sendResponse({ success: false, error: err.message });
      });
    return true; // 保持 sendResponse 通道（异步）
  }

});

// ──────────────────────────────────────────────
// 核心流程：查词 → 检查 → 加词
// ──────────────────────────────────────────────
async function handleAddWord(word) {
  try {
    // 1. 查词
    const wordData = await shanbayLookup(word);
    console.log('[shanbay] found word:', word, 'id:', wordData.id);

    // 2. 检查是否已加入
    const alreadyAdded = await shanbayCheckAdded(wordData.id);
    if (alreadyAdded) {
      console.log('[shanbay] word already in notebook:', word);
      return { success: true, wordId: wordData.id, alreadyAdded: true };
    }

    // 3. 加入生词本
    await shanbayAddWord(wordData.id, word);
    console.log('[shanbay] word added:', word);

    return { success: true, wordId: wordData.id, alreadyAdded: false };
  } catch (err) {
    console.error('[shanbay] handleAddWord error:', err.message);
    return { success: false, error: err.message };
  }
}
