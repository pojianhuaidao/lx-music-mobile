/**
 * 纯逻辑配置合并器（零 React Native 依赖，供 setting.ts 复用与单测覆盖）。
 *
 * 历史坑（v1.9.26 实测发现）：上游 mergeSetting 只允许 string/boolean/number/null，
 * 直接把 Array 值（如 common.tvRemovedSources: string[]）静默跳过——导致删除预置音源后
 * updateSetting 与启动 initSetting 都无效、音源删除后仍然存在。
 * 这里放行「原始类型数组」（字符串/数字/布尔数组），做内容等值比较并浅拷贝写入。
 *
 * 另一类坑（音源订阅源 source.subscriptions 实测发现）：对象数组同样会被静默跳过，
 * 表现为界面上「添加/删除/启用停用订阅源」按钮点了没反应（值根本没写进 setting）。
 * 这里一并放行「扁平对象数组」：逐项逐字段浅比较判断是否变化，写入时浅拷贝每一项，
 * 既保持原有引用语义（不共享原数组），又不会把未变化的值重复写入。
 */

const primitiveType = ['string', 'boolean', 'number']

export const isPrimitiveSettingValue = (val: unknown): boolean =>
  val === null || primitiveType.includes(typeof val)

export const isPrimitiveSettingArray = (val: unknown): val is Array<string | number | boolean | null> =>
  Array.isArray(val) && val.every(isPrimitiveSettingValue)

const isPlainObject = (val: unknown): val is Record<string, unknown> =>
  val != null && typeof val === 'object' && !Array.isArray(val)

const isSamePrimitiveArray = (
  a: ReadonlyArray<string | number | boolean | null>,
  b: ReadonlyArray<string | number | boolean | null>,
): boolean => {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

// 扁平对象数组逐项浅比较：订阅源这类结构只有一层原始字段，浅比较即可判定变化
const isSameObjectArray = (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>): boolean => {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    const x = a[i]
    const y = b[i]
    if (x === y) continue
    if (!isPlainObject(x) || !isPlainObject(y)) return false
    const keysX = Object.keys(x)
    const keysY = Object.keys(y)
    if (keysX.length !== keysY.length) return false
    for (const key of keysX) {
      if (x[key] !== y[key]) return false
    }
  }
  return true
}

const cloneObjectArray = (list: ReadonlyArray<unknown>) =>
  list.map(item => isPlainObject(item) ? { ...item } : item)

export const mergeSettingValues = <T extends Record<string, any>>(
  originSetting: T,
  targetSetting?: Partial<T> | null,
): {
    setting: T
    updatedSettingKeys: Array<keyof T>
    updatedSetting: Partial<T>
  } => {
  const originSettingCopy: T = { ...originSetting }
  const updatedSettingKeys: Array<keyof T> = []
  const updatedSetting: Partial<T> = {}

  if (targetSetting) {
    const originKeys = Object.keys(originSettingCopy)
    const targetKeys = Object.keys(targetSetting)
    const keysToCheck = (originKeys.length > targetKeys.length ? targetKeys : originKeys) as Array<keyof T>

    for (const key of keysToCheck) {
      const originValue = originSettingCopy[key]
      if (originValue === undefined) continue
      const targetValue: unknown = targetSetting[key]
      if (targetValue === undefined) continue

      if (Array.isArray(originValue) || Array.isArray(targetValue)) {
        if (!Array.isArray(originValue) || !Array.isArray(targetValue)) continue
        if (isPrimitiveSettingArray(originValue)) {
          if (!isPrimitiveSettingArray(targetValue)) continue
          if (isSamePrimitiveArray(originValue, targetValue)) continue
          const copied = [...targetValue]
          updatedSettingKeys.push(key)
          updatedSetting[key] = copied as T[keyof T]
          originSettingCopy[key] = copied as T[keyof T]
          continue
        }
        // 对象数组（如 source.subscriptions）同样需要放行，否则界面操作会被静默丢弃
        if (isSameObjectArray(originValue, targetValue)) continue
        const copied = cloneObjectArray(targetValue) as T[keyof T]
        updatedSettingKeys.push(key)
        updatedSetting[key] = copied
        originSettingCopy[key] = copied
        continue
      }

      if (!isPrimitiveSettingValue(targetValue) || targetValue == originValue) continue
      updatedSettingKeys.push(key)
      updatedSetting[key] = targetValue as T[keyof T]
      originSettingCopy[key] = targetValue as T[keyof T]
    }
  }

  return {
    setting: originSettingCopy,
    updatedSettingKeys,
    updatedSetting,
  }
}
