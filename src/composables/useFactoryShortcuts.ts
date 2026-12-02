import { ref, watch } from 'vue'

export const FACTORY_SHORTCUTS = [
  { id: 'disable', label: '停用', key: 'P' },
  { id: 'enable', label: '启用', key: 'Shift+P' },
  { id: 'upgrade', label: '升级', key: 'U' },
  { id: 'clear', label: '清空槽位', key: 'Shift+X' },
  { id: 'focus', label: '居中显示', key: 'F' },
  { id: 'configure', label: '打开 / 关闭配置', key: 'E' },
  { id: 'copy', label: '复制槽位配置', key: 'C' },
  { id: 'paste', label: '粘贴槽位配置', key: 'V' }
] as const

export type FactoryShortcut = typeof FACTORY_SHORTCUTS[number]['id']
const storageKey = 'factorio-production-shortcuts'
const defaultKeys = Object.fromEntries(FACTORY_SHORTCUTS.map(({ id, key }) => [id, key])) as Record<FactoryShortcut, string>

export function factoryShortcutKey(event: KeyboardEvent): string {
  if (event.ctrlKey || event.metaKey || event.altKey || !/^[a-z0-9]$/i.test(event.key)) return ''
  return (event.shiftKey ? 'Shift+' : '') + event.key.toUpperCase()
}

export function useFactoryShortcuts() {
  const defaults = () => ({
    enabled: true,
    keys: { ...defaultKeys },
    emptyOnly: false,
    confirmPaste: false,
    fitOnFocus: true
  })
  const preferences = ref(defaults())
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) {
      const saved = JSON.parse(raw)
      for (const name of ['enabled', 'emptyOnly', 'confirmPaste', 'fitOnFocus'] as const) {
        if (typeof saved?.[name] === 'boolean') preferences.value[name] = saved[name]
      }
      for (const { id } of FACTORY_SHORTCUTS) {
        const key = saved?.keys?.[id]
        if (typeof key === 'string' && /^(?:(?:Shift\+)?[A-Z0-9])?$/.test(key)) preferences.value.keys[id] = key
      }
    }
  } catch {
    preferences.value = defaults()
  }
  watch(preferences, value => {
    localStorage.setItem(storageKey, JSON.stringify(value))
  }, { deep: true })

  return { preferences, reset: () => { preferences.value = defaults() } }
}

export type FactoryShortcutPreferences = ReturnType<typeof useFactoryShortcuts>['preferences']['value']
