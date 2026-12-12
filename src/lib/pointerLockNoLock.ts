/**
 * ?nolock —— 禁用真指针锁（仅供无头截图 / 自动化使用）
 * ================================================================
 * 为什么需要这个开关
 * ----------------------------------------------------------------
 * 真 Pointer Lock 会让 Chromium 调用 Win32 `ClipCursor`，把**宿主机物理光标**
 * 强行锁进当前窗口范围。在 Playwright headless 里窗口是隐藏的，于是人在别的
 * 程序里会莫名被"关进一个看不见的方框"里，直到进程结束——按 Esc 也无效
 * （隐藏窗口没有焦点，按键传不进去）。2026-11-02 晚连续跑 24 个截图脚本时
 * 反复复现，2026-11-03 定位到此机制。
 *
 * 做法
 * ----------------------------------------------------------------
 * URL 带 `?nolock`（或 `?nolock=1`）时，把底层真 API 换成内存态：
 *   - `document.pointerLockElement` 仍会等于调用者（Drei 的
 *     PointerLockControls 和 PlayerController 的看门狗都读它）
 *   - `pointerlockchange` 照常派发（各处依赖它同步状态）
 *   - `requestPointerLock()` 仍返回 Promise（调用方会 .catch）
 * 只把"真的去锁操作系统光标"这一步去掉，其余语义与真锁完全一致。
 *
 * 不带参数时本模块不做任何事，普通玩家路径零影响。
 */
const params = new URLSearchParams(window.location.search)

/** 是否禁用了真指针锁（`?nolock` 或 `?nolock=1`） */
export const NO_POINTER_LOCK = params.has('nolock')

if (NO_POINTER_LOCK) {
  let lockedEl: Element | null = null
  const fire = () => document.dispatchEvent(new Event('pointerlockchange'))

  try {
    Object.defineProperty(Document.prototype, 'pointerLockElement', {
      configurable: true,
      get: () => lockedEl,
    })
  } catch (err) {
    // 极老内核不支持改写：回退真锁，宁可锁光标也不让页面挂掉。
    console.warn('[nolock] pointerLockElement 改写失败，回退真指针锁', err)
  }

  Element.prototype.requestPointerLock = function requestPointerLock(this: Element) {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- 指针锁 polyfill 需捕获调用元素
    lockedEl = this
    // 真锁是异步派发事件的，这里同样放到下一个任务，避免同栈内回调读到旧值。
    setTimeout(fire, 0)
    return Promise.resolve()
  } as typeof Element.prototype.requestPointerLock

  Document.prototype.exitPointerLock = function exitPointerLock() {
    if (!lockedEl) return
    lockedEl = null
    setTimeout(fire, 0)
  }

  // 便于截图脚本断言开关是否生效。
  ;(window as unknown as Record<string, unknown>).__noPointerLock = true
  console.info('[nolock] 真指针锁已禁用：鼠标不会被 ClipCursor 限制')
}
