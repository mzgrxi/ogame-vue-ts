/**
 * 等待队列逻辑模块
 * 处理建筑、科技、舰船、防御的等待队列功能
 */

import type { Planet, Player, WaitingQueueItem, Resources, Officer, BuildQueueItem } from '@/types/game'
import { BuildingType, TechnologyType, ShipType, DefenseType, OfficerType } from '@/types/game'
import * as buildingLogic from './buildingLogic'
import * as researchLogic from './researchLogic'
import * as shipLogic from './shipLogic'
import * as resourceLogic from './resourceLogic'
import * as publicLogic from './publicLogic'
import * as officerLogic from './officerLogic'
import * as buildingValidation from './buildingValidation'
import * as researchValidation from './researchValidation'
import * as shipValidation from './shipValidation'

/**
 * 获取等待队列最大容量
 * 与正式队列相同（建筑: 3 + 纳米工厂等级，科技: 3 + 计算机技术等级，最多10）
 */
export const getMaxBuildWaitingQueue = (planet: Planet, additionalBuildQueue: number = 0): number => {
  return publicLogic.getMaxBuildQueue(planet, additionalBuildQueue)
}

export const getMaxResearchWaitingQueue = (technologies: Partial<Record<TechnologyType, number>>): number => {
  return publicLogic.getMaxResearchQueue(technologies)
}

/**
 * 创建建筑等待队列项
 */
export const createBuildingWaitingItem = (buildingType: BuildingType, targetLevel: number, planetId: string): WaitingQueueItem => {
  return {
    id: `waiting_building_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: 'building',
    itemType: buildingType,
    targetLevel,
    priority: Date.now(),
    addedTime: Date.now(),
    planetId
  }
}

/**
 * 创建拆除等待队列项
 */
export const createDemolishWaitingItem = (buildingType: BuildingType, targetLevel: number, planetId: string): WaitingQueueItem => {
  return {
    id: `waiting_demolish_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: 'demolish',
    itemType: buildingType,
    targetLevel,
    priority: Date.now(),
    addedTime: Date.now(),
    planetId
  }
}

/**
 * 创建科技等待队列项
 */
export const createResearchWaitingItem = (techType: TechnologyType, targetLevel: number): WaitingQueueItem => {
  return {
    id: `waiting_tech_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: 'technology',
    itemType: techType,
    targetLevel,
    priority: Date.now(),
    addedTime: Date.now()
  }
}

/**
 * 创建舰船等待队列项
 */
export const createShipWaitingItem = (shipType: ShipType, quantity: number, planetId: string): WaitingQueueItem => {
  return {
    id: `waiting_ship_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: 'ship',
    itemType: shipType,
    quantity,
    priority: Date.now(),
    addedTime: Date.now(),
    planetId
  }
}

/**
 * 创建防御等待队列项
 */
export const createDefenseWaitingItem = (defenseType: DefenseType, quantity: number, planetId: string): WaitingQueueItem => {
  return {
    id: `waiting_defense_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: 'defense',
    itemType: defenseType,
    quantity,
    priority: Date.now(),
    addedTime: Date.now(),
    planetId
  }
}

/**
 * 计算等待队列项的预估成本
 */
export const calculateWaitingItemCost = (item: WaitingQueueItem): Resources => {
  switch (item.type) {
    case 'building':
      return buildingLogic.calculateBuildingCost(item.itemType as BuildingType, item.targetLevel || 1)
    case 'demolish':
      // 拆除不需要资源
      return { metal: 0, crystal: 0, deuterium: 0, darkMatter: 0, energy: 0 }
    case 'technology':
      return researchLogic.calculateTechnologyCost(item.itemType as TechnologyType, item.targetLevel || 1)
    case 'ship':
      return shipLogic.calculateShipCost(item.itemType as ShipType, item.quantity || 1)
    case 'defense':
      return shipLogic.calculateDefenseCost(item.itemType as DefenseType, item.quantity || 1)
    default:
      return { metal: 0, crystal: 0, deuterium: 0, darkMatter: 0, energy: 0 }
  }
}

/**
 * 检查资源是否足够执行等待队列项
 */
export const canExecuteWaitingItem = (item: WaitingQueueItem, resources: Resources): boolean => {
  const cost = calculateWaitingItemCost(item)
  return resourceLogic.checkResourcesAvailable(resources, cost)
}

/**
 * 检查是否可以添加到建筑等待队列
 */
export const canAddToBuildWaitingQueue = (
  planet: Planet,
  item: WaitingQueueItem,
  officers: Record<OfficerType, Officer>
): { canAdd: boolean; reason?: string } => {
  const bonuses = officerLogic.calculateActiveBonuses(officers, Date.now())
  const maxQueue = getMaxBuildWaitingQueue(planet, bonuses.additionalBuildQueue)
  const waitingQueue = planet.waitingBuildQueue || []

  if (waitingQueue.length >= maxQueue) {
    return { canAdd: false, reason: 'errors.waitingQueueFull' }
  }

  // 建筑允许多次排队（比如金属矿升级到2、3、4、5级）
  // 拆除类型：不允许重复排队
  if (item.type === 'demolish') {
    const buildingType = item.itemType as BuildingType
    const existsInWaiting = waitingQueue.some(q => q.type === 'demolish' && q.itemType === buildingType)
    const existsInQueue = planet.buildQueue.some(q => q.type === 'demolish' && q.itemType === buildingType)
    if (existsInWaiting || existsInQueue) {
      return { canAdd: false, reason: 'errors.buildingAlreadyInQueue' }
    }
  }

  return { canAdd: true }
}

/**
 * 检查是否可以添加到研究等待队列
 */
export const canAddToResearchWaitingQueue = (player: Player, _item: WaitingQueueItem): { canAdd: boolean; reason?: string } => {
  const maxQueue = getMaxResearchWaitingQueue(player.technologies)
  const waitingQueue = player.waitingResearchQueue || []

  if (waitingQueue.length >= maxQueue) {
    return { canAdd: false, reason: 'errors.waitingQueueFull' }
  }

  // 科技允许多次排队（比如能源技术升级到2、3、4、5级）
  return { canAdd: true }
}

/**
 * 添加到建筑等待队列
 */
export const addToBuildWaitingQueue = (planet: Planet, item: WaitingQueueItem): void => {
  // 确保数组存在（向后兼容）
  if (!planet.waitingBuildQueue) {
    planet.waitingBuildQueue = []
  }
  planet.waitingBuildQueue.push(item)
  // 按优先级排序（数字越小越靠前）
  planet.waitingBuildQueue.sort((a, b) => a.priority - b.priority)
}

/**
 * 添加到研究等待队列
 */
export const addToResearchWaitingQueue = (player: Player, item: WaitingQueueItem): void => {
  // 确保数组存在（向后兼容）
  if (!player.waitingResearchQueue) {
    player.waitingResearchQueue = []
  }
  player.waitingResearchQueue.push(item)
  // 按优先级排序
  player.waitingResearchQueue.sort((a, b) => a.priority - b.priority)
}

/**
 * 从建筑等待队列移除
 */
export const removeFromBuildWaitingQueue = (planet: Planet, itemId: string): WaitingQueueItem | null => {
  if (!planet.waitingBuildQueue) return null
  const index = planet.waitingBuildQueue.findIndex(q => q.id === itemId)
  if (index === -1) return null
  const [removed] = planet.waitingBuildQueue.splice(index, 1)
  return removed ?? null
}

/**
 * 从研究等待队列移除
 */
export const removeFromResearchWaitingQueue = (player: Player, itemId: string): WaitingQueueItem | null => {
  if (!player.waitingResearchQueue) return null
  const index = player.waitingResearchQueue.findIndex(q => q.id === itemId)
  if (index === -1) return null
  const [removed] = player.waitingResearchQueue.splice(index, 1)
  return removed ?? null
}

/** 查找等待研究实际使用的实验室。 */
export const findWaitingResearchPlanet = (player: Player): Planet | undefined => {
  return player.planets.find(planet => (planet.buildings[BuildingType.ResearchLab] || 0) > 0)
}

const isBuildQueueFull = (planet: Planet, officers: Record<OfficerType, Officer>): boolean => {
  const bonuses = officerLogic.calculateActiveBonuses(officers, Date.now())
  const maxQueue = publicLogic.getMaxBuildQueue(planet, bonuses.additionalBuildQueue)
  const queueCount = planet.buildQueue.filter(item => item.type === 'building' || item.type === 'demolish').length
  return queueCount >= maxQueue
}

/** 返回等待项转入正式队列前遇到的阻塞原因。 */
export const getWaitingItemBlocker = (
  item: WaitingQueueItem,
  planet: Planet | undefined,
  player: Player,
  officers: Record<OfficerType, Officer>
): string | undefined => {
  if (item.type === 'technology') {
    if (!planet) return 'queue.waitingResearchLab'
    if (player.researchQueue.length >= publicLogic.getMaxResearchQueue(player.technologies)) {
      return 'errors.researchQueueFull'
    }
    const techType = item.itemType as TechnologyType
    const currentLevel = player.technologies[techType] || 0
    if (currentLevel >= (item.targetLevel || currentLevel + 1)) return 'errors.levelAlreadyReached'
    return researchValidation.validateTechnologyResearch(planet, techType, player.technologies, player.researchQueue).reason
  }

  if (!planet) return 'errors.planetNotFound'
  if (isBuildQueueFull(planet, officers)) return 'errors.buildQueueFull'

  switch (item.type) {
    case 'building': {
      const buildingType = item.itemType as BuildingType
      const currentLevel = planet.buildings[buildingType] || 0
      if (currentLevel >= (item.targetLevel || currentLevel + 1)) return 'errors.levelAlreadyReached'
      return buildingValidation.validateBuildingUpgrade(planet, buildingType, player.technologies, officers).reason
    }
    case 'demolish': {
      const buildingType = item.itemType as BuildingType
      const currentLevel = planet.buildings[buildingType] || 0
      if (currentLevel <= 0 || currentLevel <= (item.targetLevel || currentLevel - 1)) return 'errors.buildingLevelZero'
      if (planet.buildQueue.some(q => (q.type === 'building' || q.type === 'demolish') && q.itemType === buildingType)) {
        return 'errors.buildingAlreadyInQueue'
      }
      return buildingValidation.validateBuildingDemolish(planet, buildingType, officers).reason
    }
    case 'ship':
      return shipValidation.validateShipBuild(planet, item.itemType as ShipType, item.quantity || 1, player.technologies).reason
    case 'defense':
      return shipValidation.validateDefenseBuild(planet, item.itemType as DefenseType, item.quantity || 1, player.technologies).reason
  }
}

/** 将符合条件的建造等待项转入正式队列。 */
export const processPlanetWaitingQueue = (
  planet: Planet,
  player: Player,
  officers: Record<OfficerType, Officer>
): { executed: WaitingQueueItem[]; messages: string[] } => {
  const executed: WaitingQueueItem[] = []
  const messages: string[] = []
  for (const item of [...(planet.waitingBuildQueue || [])]) {
    if (item.type === 'technology' || getWaitingItemBlocker(item, planet, player, officers)) continue

    let queueItem: BuildQueueItem
    switch (item.type) {
      case 'building':
        queueItem = buildingValidation.executeBuildingUpgrade(planet, item.itemType as BuildingType, officers)
        break
      case 'demolish':
        queueItem = buildingValidation.executeBuildingDemolish(planet, item.itemType as BuildingType, officers)
        break
      case 'ship':
        queueItem = shipValidation.executeShipBuild(planet, item.itemType as ShipType, item.quantity || 1, officers)
        break
      case 'defense':
        queueItem = shipValidation.executeDefenseBuild(planet, item.itemType as DefenseType, item.quantity || 1, officers)
        break
      default:
        continue
    }

    planet.buildQueue.push(queueItem)
    removeFromBuildWaitingQueue(planet, item.id)
    executed.push(item)
    messages.push('queue.movedToQueue')
  }
  return { executed, messages }
}

/** 将符合条件的研究等待项转入正式队列。 */
export const processResearchWaitingQueue = (
  player: Player,
  currentPlanet: Planet,
  officers: Record<OfficerType, Officer>
): { executed: WaitingQueueItem[]; messages: string[] } => {
  const executed: WaitingQueueItem[] = []
  const messages: string[] = []
  for (const item of [...(player.waitingResearchQueue || [])]) {
    if (item.type !== 'technology' || getWaitingItemBlocker(item, currentPlanet, player, officers)) continue

    const techType = item.itemType as TechnologyType
    const currentLevel = player.technologies[techType] || 0
    const { queueItem } = researchValidation.executeTechnologyResearch(
      currentPlanet, techType, currentLevel, officers, player.technologies, player.planets
    )
    player.researchQueue.push(queueItem)
    removeFromResearchWaitingQueue(player, item.id)
    executed.push(item)
    messages.push('queue.movedToQueue')
  }
  return { executed, messages }
}

/**
 * 处理所有等待队列（在 gameLoop 中调用）
 */
export const processAllWaitingQueues = (player: Player, _now: number): { executed: WaitingQueueItem[]; messages: string[] } => {
  const allExecuted: WaitingQueueItem[] = []
  const allMessages: string[] = []

  // 处理所有星球的建筑等待队列
  for (const planet of player.planets) {
    const result = processPlanetWaitingQueue(planet, player, player.officers)
    allExecuted.push(...result.executed)
    allMessages.push(...result.messages)
  }

  // 处理研究等待队列（使用第一个有研究实验室的星球）
  const labPlanet = findWaitingResearchPlanet(player)
  if (labPlanet) {
    const result = processResearchWaitingQueue(player, labPlanet, player.officers)
    allExecuted.push(...result.executed)
    allMessages.push(...result.messages)
  }

  return { executed: allExecuted, messages: allMessages }
}

/**
 * 获取等待队列项的显示名称
 */
export const getWaitingItemName = (item: WaitingQueueItem): string => {
  switch (item.type) {
    case 'building':
    case 'demolish':
      return `buildings.${item.itemType}`
    case 'technology':
      return `technologies.${item.itemType}`
    case 'ship':
      return `ships.${item.itemType}`
    case 'defense':
      return `defenses.${item.itemType}`
    default:
      return 'unknown'
  }
}
