"""
扇贝 API v3 接口测试脚本
用途：验证扇贝查词和加词接口是否可用

使用方式：
  1. 先在浏览器登录 https://web.shanbay.com
  2. 按 F12 → Application → Cookies → shanbay.com
  3. 复制 auth_token 的值填入下方 AUTH_TOKEN
  4. 运行：python test_shanbay_api.py
"""

import requests
import json
import sys

# ─── 配置区 ───
# 从浏览器 DevTools 复制 auth_token cookie 值
AUTH_TOKEN = ""

API_V3 = "https://apiv3.shanbay.com"


def get_cookies():
    """构造请求 cookies"""
    if AUTH_TOKEN:
        return {"auth_token": AUTH_TOKEN}
    return {}


def test_search(word="hello"):
    """测试1：查词接口 (v3)"""
    print(f"\n{'='*50}")
    print(f"[TEST 1] 查词: {word}")
    print(f"URL: {API_V3}/abc/words/senses?vocabulary_content={word}")
    print(f"{'='*50}")

    url = f"{API_V3}/abc/words/senses?vocabulary_content={word}"
    resp = requests.get(url, cookies=get_cookies(), timeout=10)
    print(f"状态码: {resp.status_code}")

    try:
        data = resp.json()
    except Exception:
        print(f"响应(非JSON): {resp.text[:300]}")
        return None

    print(f"响应: {json.dumps(data, ensure_ascii=False, indent=2)[:500]}")

    if resp.status_code == 200 and data.get("id"):
        print(f"✅ 查词成功! word_id={data['id']}, content={data.get('content', '')}")
        return data["id"]
    elif resp.status_code == 401:
        print("❌ 未认证 (401)，请检查 auth_token")
        return None
    else:
        print(f"❌ 查词失败: {data.get('msg', 'unknown')}")
        return None


def test_check_added(word_id):
    """测试2：检查单词是否已在生词本"""
    print(f"\n{'='*50}")
    print(f"[TEST 2] 检查已添加: vocab_id={word_id}")
    print(f"{'='*50}")

    url = f"{API_V3}/wordscollection/words_check?vocab_ids={word_id}"
    resp = requests.get(url, cookies=get_cookies(), timeout=10)
    print(f"状态码: {resp.status_code}")

    try:
        data = resp.json()
    except Exception:
        print(f"响应(非JSON): {resp.text[:300]}")
        return False

    print(f"响应: {json.dumps(data, ensure_ascii=False, indent=2)[:300]}")

    exists = data.get("data", {}).get("objects", [{}])[0].get("exists", False)
    print(f"已在生词本: {exists}")
    return exists


def test_add_word(word_id, word="hello"):
    """测试3：加词接口 (v3)"""
    print(f"\n{'='*50}")
    print(f"[TEST 3] 加词: vocab_id={word_id}, word={word}")
    print(f"{'='*50}")

    url = f"{API_V3}/news/words"
    payload = {
        "vocab_id": word_id,
        "summary": word,
        "article_id": "",
        "business_id": 2,
        "paragraph_id": "",
        "sentence_id": "",
        "source_content": "",
        "source_name": "",
    }

    resp = requests.post(
        url,
        json=payload,
        cookies=get_cookies(),
        headers={"Content-Type": "application/json"},
        timeout=10,
    )
    print(f"状态码: {resp.status_code}")

    try:
        data = resp.json()
    except Exception:
        print(f"响应(非JSON): {resp.text[:300]}")
        return False

    print(f"响应: {json.dumps(data, ensure_ascii=False, indent=2)[:300]}")

    if resp.status_code == 200 or data.get("msg") == "success":
        print("✅ 加词成功!")
        return True
    elif resp.status_code == 401:
        print("❌ 未认证 (401)")
        return False
    else:
        print(f"❌ 加词失败: {data.get('msg', 'unknown')}")
        return False


# ─── 主流程 ───
if __name__ == "__main__":
    if not AUTH_TOKEN:
        print("=" * 50)
        print("请先配置 AUTH_TOKEN!")
        print()
        print("步骤:")
        print("1. 在 Chrome 打开 https://web.shanbay.com 并登录")
        print("2. 按 F12 → Application → Cookies → shanbay.com")
        print("3. 找到 auth_token 的值并复制")
        print("4. 填入本脚本的 AUTH_TOKEN 变量")
        print("=" * 50)
        sys.exit(1)

    print("🔍 扇贝 API v3 接口测试")
    print(f"API: {API_V3}")
    print(f"auth_token 长度: {len(AUTH_TOKEN)} 字符")

    # 测试查词
    word_id = test_search("hello")
    if not word_id:
        print("\n⛔ 查词失败，请检查 auth_token 是否有效")
        sys.exit(1)

    # 测试检查已添加
    test_check_added(word_id)

    # 测试加词
    test_add_word(word_id, "hello")

    print(f"\n{'='*50}")
    print("🎉 所有测试完成!")
    print(f"{'='*50}")
