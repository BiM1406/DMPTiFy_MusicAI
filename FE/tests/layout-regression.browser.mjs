import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const [origin, browser, evidenceDirectory] = process.argv.slice(2);
assert.ok(origin && browser, 'Usage: node FE/tests/layout-regression.browser.mjs <origin> <browser> [evidence directory]');

async function until(check, label) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await check()) return;
    await delay(80);
  }
  throw new Error('Timed out: ' + label);
}

const profile = mkdtempSync(join(tmpdir(), 'dmptify-layout-'));
const chrome = spawn(browser, [
  '--headless', '--disable-gpu', '--no-first-run', '--disable-background-networking',
  '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
], { stdio: 'ignore', windowsHide: true });
let socket;
try {
  const portFile = join(profile, 'DevToolsActivePort');
  await until(() => existsSync(portFile), 'browser');
  const port = readFileSync(portFile, 'utf8').split(/\r?\n/)[0];
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl);
  await until(() => socket.readyState === WebSocket.OPEN, 'CDP connection');
  let sequence = 0;
  const pending = new Map();
  const exceptions = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails.text);
    pending.get(message.id)?.(message);
  };
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++sequence;
      const timer = setTimeout(() => reject(new Error(method)), 6000);
      pending.set(id, message => {
        clearTimeout(timer);
        pending.delete(id);
        if (message.error) reject(new Error(method));
        else resolve(message.result);
      });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  const evaluate = async expression => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true });
    return result.result.value;
  };
  const present = selector => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`);
  const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)})?.click()`);
  const viewport = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Network.setBlockedURLs', { urls: ['*://*.youtube.com/*', '*://*.googlevideo.com/*'] });
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `
    const network = window.fetch.bind(window);
    const scenario = new URL(location.href).searchParams.get('scenario');
    window.fetch = async (url, options) => {
      if (String(url).includes('/v1/ai/conversation')) {
        let timer;
        const recommend = JSON.parse(options.body).message.includes('tập trung');
        return new Response(new ReadableStream({
          start(stream) {
            const send = event => stream.enqueue(new TextEncoder().encode(JSON.stringify(event) + '\\n'));
            const fence = String.fromCharCode(96).repeat(3);
            send({type:'delta',text:recommend ? 'Bạn có thể nghe **Chuyện Đôi Ta**.' :
              '**Kiểm tra**\\n' + 'Nội dung hội thoại dài. '.repeat(90) + '\\n' + fence + 'js\\n' + 'A'.repeat(220) + '\\n' + fence});
            timer = setTimeout(() => {
              send({type:'delta',text:' Kết thúc.'});
              send({type:'done',provider:'gemini',intent:recommend ? 'MUSIC_RECOMMENDATION' : 'GENERAL_QUESTION'});stream.close();
            }, 3200);
            options.signal.addEventListener('abort', () => {clearTimeout(timer);stream.error(new DOMException('Stopped','AbortError'));}, {once:true});
          },
          cancel() {clearTimeout(timer);}
        }));
      }
      if (String(url).endsWith('/v1/songs') && scenario) {
        await new Promise(resolve => setTimeout(resolve, 850));
        return scenario === 'empty' ? Response.json({success:true,data:[]}) : Response.json({error:{code:'AI_ONLY'}},{status:503});
      }
      return network(url, options);
    };
  ` });

  async function navigate(scenario) {
    await cdp('Page.navigate', { url: origin + '/' + (scenario ? '?scenario=' + scenario : '') });
    await until(() => present('.catalog-hero'), 'hero');
  }
  async function openChat() {
    await until(async () => {
      if (await present('[data-chat]')) return true;
      await click('.catalog-hero-actions button:nth-child(2)');
      return false;
    }, 'drawer');
  }
  async function geometry(label) {
    const boxes = await evaluate(`(() => {
      const rect = s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && {x:r.x,w:r.width,right:r.right,top:r.top,bottom:r.bottom}; };
      const main = document.querySelector('.catalog-feed');
      const css = getComputedStyle(main);
      const chatFeed = document.querySelector('.chat-feed');
      return {width: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth,
        workspace: rect('.app-workspace'), main: rect('.catalog-feed'), hero: rect('.catalog-hero'),
        contentWidth: main.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight),
        chat: rect('[data-chat]'), player: rect('.app-player'),
        feedBottom: rect('.chat-feed')?.bottom, composerTop: rect('.chat-composer')?.top,
        feedWidth: chatFeed && [chatFeed.clientWidth, chatFeed.scrollWidth]};
    })()`);
    assert.ok(boxes.scrollWidth <= boxes.width + 1, label + ' root overflow');
    assert.ok(Math.abs(boxes.main.x - boxes.workspace.x) <= 1, label + ' main shifted right');
    assert.ok(Math.abs(boxes.main.w - boxes.workspace.w) <= 1, label + ' workspace width');
    assert.ok(Math.abs(boxes.hero.w - boxes.contentWidth) <= 2, label + ' hero width');
    assert.ok(boxes.player?.w > 0, label + ' player missing');
    if (boxes.chat) {
      assert.ok(boxes.chat.bottom <= boxes.player.top + 1, label + ' drawer covers player');
      assert.ok(boxes.feedBottom <= boxes.composerTop + 1, label + ' composer covers feed');
      assert.ok(boxes.feedWidth[1] <= boxes.feedWidth[0] + 1, label + ' chat feed overflow');
      if (boxes.width >= 1280) assert.ok(boxes.workspace.right <= boxes.chat.x, label + ' dock overlaps workspace');
    }
    return boxes;
  }
  async function screenshot(name) {
    if (!evidenceDirectory) return;
    const { data } = await cdp('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(evidenceDirectory, name + '.png'), Buffer.from(data, 'base64'));
  }

  await viewport(1920, 1080);
  await navigate('unavailable');
  await until(() => present('.library-status[role=alert]'), 'catalog unavailable');
  await openChat();
  assert.ok(await present('.idle-player'));
  assert.equal(await evaluate("document.querySelector('.catalog-feed').innerText.includes('0 bài hát')"), false);
  const desktop = await geometry('1920 unavailable');
  await screenshot('after-1920');
  await viewport(390, 844);
  await geometry('390 unavailable');
  await screenshot('after-390');
  await click('.chat-header button:last-child');
  await navigate('empty');
  await until(() => evaluate("document.querySelector('.catalog-feed')?.innerText.includes('Thư viện chưa có bài hát')"), 'empty');
  await geometry('empty');

  await viewport(1920, 1080);
  await navigate();
  await until(() => present('.catalog-track'), 'showcase songs');
  assert.equal(await evaluate("document.querySelectorAll('.catalog-track').length"), 15);
  for (const [width, height] of [[1920,1080],[1536,864],[1440,900],[1366,768],[1280,720],[1024,768],[768,1024],[390,844],[360,800]]) {
    await viewport(width, height);
    await geometry(width + ' closed');
    await openChat();
    await geometry(width + ' open');
    await click('.chat-header button:last-child');
  }
  for (const zoom of [.8, 1, 1.25, 1.5, 2]) {
    await viewport(Math.round(1920 / zoom), Math.round(1080 / zoom));
    await openChat();
    await geometry(zoom + ' equivalent CSS viewport');
    await click('.chat-header button:last-child');
  }
  await viewport(1440, 900);
  await openChat();
  await evaluate("document.querySelector('.chat-prompts').open = true");
  await click('.chat-prompts button');
  await until(() => present('.chat-feed pre'), 'streamed markdown');
  await geometry('streaming');
  await click('[aria-label="Dừng phản hồi"]');
  await until(() => present('[aria-label="Thử lại"]'), 'stop and retry');
  await click('[aria-label="Thử lại"]');
  await until(() => present('[aria-label="Tạo lại phản hồi"]'), 'regenerate action');
  await screenshot('after-1440-catalog-chat');
  await click('.chat-header button:last-child');
  await openChat();
  assert.ok(await present('.chat-bubble'));
  await cdp('Page.reload');
  await until(() => present('.catalog-track'), 'reload catalog');
  await openChat();
  await until(() => present('.chat-feed pre'), 'reload history');
  await evaluate("document.querySelector('.chat-prompts').open = true");
  await click('.chat-prompts button:nth-child(2)');
  await until(() => evaluate(`[...document.querySelectorAll('.chat-bubble-ai button')]
    .some(button => button.textContent.includes('Chuyện Đôi Ta'))`), 'verified recommendation action');
  await click('[aria-label="Cuộc trò chuyện mới"]');
  assert.equal(await present('.chat-bubble'), false);
  assert.deepEqual(exceptions, []);
  console.log('PASS layout, 9 viewports, 5 zoom-equivalent widths, unavailable/empty/showcase, chat stream/stop/retry/reset.');
  console.log(JSON.stringify(desktop));
} finally {
  socket?.close();
  chrome.kill();
}
