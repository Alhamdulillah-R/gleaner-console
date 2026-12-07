/**
 * 复制文本。控制台常经 http 打开, 那里没有 navigator.clipboard, 所以用选中文本再 copy 的办法。
 */
export function copyText(text: string): boolean {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  // 放进当前打开的 dialog 里, 模态 dialog 外的元素选不中
  const host = document.querySelector('dialog[open]') ?? document.body
  host.appendChild(area)
  area.select()
  const done = document.execCommand('copy')
  host.removeChild(area)
  return done
}
