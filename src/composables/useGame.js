import { ref, computed, onMounted, onUnmounted } from 'vue'

export function useGame() {
  const temperature = ref(80)
  const heat = ref(50)
  const wood = ref(10)
  const food = ref(5)
  const hide = ref(0)
  const tools = ref(0)
  const isDay = ref(true)
  const dayCount = ref(1)
  const isBlizzard = ref(false)
  const gameOver = ref(false)
  const gameOverReason = ref('')
  const actionLog = ref([])

  const MAX_DAILY_ACTIONS = 4
  const actionQueue = ref([])
  const executedActions = ref([])
  const isExecutingQueue = ref(false)

  const DAY_DURATION = 60000
  const NIGHT_DURATION = 40000
  const HEAT_CONSUMPTION_RATE = 2
  const BLIZZARD_CHANCE = 0.15

  const ACTIONS_META = {
    chop: { name: '砍柴', icon: '🪓', baseTempCost: 5, type: 'gather' },
    hunt: { name: '狩猎', icon: '🏹', baseTempCost: 8, type: 'gather' },
    craft: { name: '制作工具', icon: '🔨', baseTempCost: 6, type: 'craft' },
    fire: { name: '生火', icon: '🔥', baseTempCost: 0, type: 'warm' },
    eat: { name: '进食', icon: '🍖', baseTempCost: 0, type: 'nourish' }
  }

  let dayNightTimer = null
  let nightConsumptionTimer = null
  let autoSaveTimer = null

  const isNight = computed(() => !isDay.value)
  const isDanger = computed(() => temperature.value < 30)
  const canMakeFire = computed(() => wood.value >= 3)
  const canHunt = computed(() => tools.value > 0)
  const huntSuccessRate = computed(() => 0.3 + tools.value * 0.15)
  const canCraftTools = computed(() => wood.value >= 2 && hide.value >= 1)
  const remainingSlots = computed(() => MAX_DAILY_ACTIONS - actionQueue.value.length)
  const queueFull = computed(() => remainingSlots.value <= 0)

  function addLog(message, type = 'info') {
    const timestamp = new Date().toLocaleTimeString()
    actionLog.value.unshift({ message, type, timestamp })
    if (actionLog.value.length > 20) {
      actionLog.value.pop()
    }
  }

  function checkGameOver() {
    if (temperature.value <= 20) {
      gameOver.value = true
      gameOverReason.value = '体温过低，你在严寒中失去了意识...'
      stopTimers()
      addLog('游戏结束：体温过低！', 'danger')
    }
    if (temperature.value >= 100) {
      temperature.value = 100
    }
  }

  function consumeHeat() {
    if (gameOver.value) return

    const multiplier = isBlizzard.value ? 2 : 1
    const consumption = HEAT_CONSUMPTION_RATE * multiplier

    if (heat.value >= consumption) {
      heat.value -= consumption
      if (temperature.value < 80) {
        temperature.value = Math.min(80, temperature.value + 1)
      }
    } else {
      heat.value = 0
      temperature.value = Math.max(0, temperature.value - consumption)
      addLog('热量不足！体温正在下降...', 'warning')
    }

    checkGameOver()
  }

  function calculateActionModifiers(actionIndex, totalActions) {
    const modifiers = {
      tempCostMultiplier: 1,
      gainMultiplier: 1,
      huntSuccessBonus: 0,
      extraHeatPerAction: 0,
      description: ''
    }

    const queue = actionQueue.value
    const beforeActions = queue.slice(0, actionIndex)
    const hasFireBefore = beforeActions.some(a => a.type === 'fire')
    const hasEatBefore = beforeActions.some(a => a.type === 'eat')
    const hasCraftBefore = beforeActions.some(a => a.type === 'craft')
    const hasChopBefore = beforeActions.some(a => a.type === 'chop')

    if (hasFireBefore) {
      modifiers.tempCostMultiplier *= 0.7
      modifiers.extraHeatPerAction = 2
      modifiers.description += '先烤暖了身子，'
    }
    if (hasEatBefore) {
      modifiers.gainMultiplier *= 1.25
      modifiers.description += '吃得饱浑身有力，'
    }
    if (hasCraftBefore && queue[actionIndex].type === 'hunt') {
      modifiers.huntSuccessBonus += 0.2
      modifiers.description += '手持趁手的工具，'
    }
    if (hasChopBefore && queue[actionIndex].type === 'craft') {
      modifiers.gainMultiplier *= 1.15
      modifiers.description += '备足了好木料，'
    }

    if (actionIndex >= 2) {
      modifiers.tempCostMultiplier *= 1.15
      modifiers.description += '体力有所下降，'
    }

    return modifiers
  }

  function addToQueue(actionType) {
    if (isNight.value || gameOver.value || isExecutingQueue.value) return false
    if (queueFull.value) {
      addLog('今日行动槽已用完！', 'warning')
      return false
    }

    const meta = ACTIONS_META[actionType]
    if (!meta) return false

    if (actionType === 'fire' && !canMakeFire.value) {
      addLog('木头不足：生火需要 3 木头', 'warning')
      return false
    }
    if (actionType === 'craft' && !canCraftTools.value) {
      addLog('材料不足：需要 2 木头和 1 兽皮', 'warning')
      return false
    }
    if (actionType === 'eat' && food.value <= 0) {
      addLog('没有食物了！', 'warning')
      return false
    }
    if (actionType === 'hunt' && !canHunt.value) {
      addLog('没有工具无法狩猎！请先制作工具。', 'warning')
      return false
    }

    actionQueue.value.push({
      type: actionType,
      name: meta.name,
      icon: meta.icon,
      id: Date.now() + Math.random()
    })
    addLog(`排程：${meta.icon} ${meta.name} 加入今日计划`, 'action')
    return true
  }

  function removeFromQueue(index) {
    if (isExecutingQueue.value) return
    if (index < 0 || index >= actionQueue.value.length) return

    const removed = actionQueue.value.splice(index, 1)[0]
    addLog(`取消排程：${removed.icon} ${removed.name}`, 'info')
  }

  function moveQueueItem(fromIndex, toIndex) {
    if (isExecutingQueue.value) return
    if (fromIndex < 0 || fromIndex >= actionQueue.value.length) return
    if (toIndex < 0 || toIndex >= actionQueue.value.length) return

    const [item] = actionQueue.value.splice(fromIndex, 1)
    actionQueue.value.splice(toIndex, 0, item)
    addLog(`调整顺序：${item.icon} ${item.name} 移到第 ${toIndex + 1} 位`, 'info')
  }

  function clearQueue() {
    if (isExecutingQueue.value) return
    if (actionQueue.value.length === 0) return

    actionQueue.value = []
    addLog('清空了今日的排程计划', 'info')
  }

  function executeActionWithModifier(actionType, modifiers) {
    const meta = ACTIONS_META[actionType]
    const multiplier = (isBlizzard.value ? 2 : 1) * modifiers.tempCostMultiplier

    switch (actionType) {
      case 'chop': {
        const tempCost = Math.round(meta.baseTempCost * multiplier)
        temperature.value = Math.max(0, temperature.value - tempCost)
        const woodBase = Math.floor(Math.random() * 3) + 2
        const woodGained = Math.max(1, Math.round(woodBase * modifiers.gainMultiplier))
        wood.value += woodGained
        if (modifiers.extraHeatPerAction > 0) {
          heat.value = Math.min(100, heat.value + modifiers.extraHeatPerAction)
        }
        addLog(`${modifiers.description}砍柴：获得 ${woodGained} 木头，消耗 ${tempCost} 体温`, 'action')

        if (Math.random() < BLIZZARD_CHANCE * 0.5) {
          triggerBlizzard()
        }
        checkGameOver()
        break
      }
      case 'hunt': {
        const tempCost = Math.round(meta.baseTempCost * multiplier)
        temperature.value = Math.max(0, temperature.value - tempCost)
        const actualHuntRate = Math.min(0.95, huntSuccessRate.value + modifiers.huntSuccessBonus)

        if (Math.random() < actualHuntRate) {
          const foodBase = Math.floor(Math.random() * 3) + 2
          const hideBase = Math.floor(Math.random() * 2) + 1
          const foodGained = Math.max(1, Math.round(foodBase * modifiers.gainMultiplier))
          const hideGained = Math.max(1, Math.round(hideBase * modifiers.gainMultiplier))
          food.value += foodGained
          hide.value += hideGained
          if (modifiers.extraHeatPerAction > 0) {
            heat.value = Math.min(100, heat.value + modifiers.extraHeatPerAction)
          }
          addLog(`${modifiers.description}狩猎成功：获得 ${foodGained} 食物，${hideGained} 兽皮，消耗 ${tempCost} 体温（成功率 ${Math.round(actualHuntRate * 100)}%）`, 'success')
        } else {
          addLog(`${modifiers.description}狩猎失败：消耗 ${tempCost} 体温，空手而归（成功率 ${Math.round(actualHuntRate * 100)}%）`, 'warning')
        }

        if (Math.random() < BLIZZARD_CHANCE * 0.5) {
          triggerBlizzard()
        }
        checkGameOver()
        break
      }
      case 'craft': {
        if (wood.value < 2 || hide.value < 1) {
          addLog('材料不足：无法制作工具', 'warning')
          return
        }
        const tempCost = Math.round(meta.baseTempCost * multiplier)
        wood.value -= 2
        hide.value -= 1
        const toolsGained = Math.random() < (modifiers.gainMultiplier - 1) ? 2 : 1
        tools.value += toolsGained
        temperature.value = Math.max(0, temperature.value - tempCost)
        if (modifiers.extraHeatPerAction > 0) {
          heat.value = Math.min(100, heat.value + modifiers.extraHeatPerAction)
        }

        const extraNote = toolsGained > 1 ? '，工艺精进额外获得 1 工具！' : ''
        addLog(`${modifiers.description}制作工具：获得 ${toolsGained} 工具，消耗 ${tempCost} 体温${extraNote}`, 'success')
        checkGameOver()
        break
      }
      case 'fire': {
        if (wood.value < 3) {
          addLog('木头不足：生火需要 3 木头', 'warning')
          return
        }
        wood.value -= 3
        const heatGained = Math.floor(Math.random() * 20) + 25
        heat.value = Math.min(100, heat.value + heatGained)
        temperature.value = Math.min(100, temperature.value + 10)
        addLog(`🔥 生火：获得 ${heatGained} 热量，体温上升 10。温暖了后续行动！`, 'success')
        break
      }
      case 'eat': {
        if (food.value < 1) {
          addLog('没有食物了！', 'warning')
          return
        }
        food.value -= 1
        const tempGained = Math.floor(Math.random() * 10) + 5
        temperature.value = Math.min(100, temperature.value + tempGained)
        addLog(`🍖 进食：体温恢复 ${tempGained}。吃饱了更有力气干活！`, 'success')
        break
      }
    }
  }

  async function executeQueue() {
    if (isExecutingQueue.value || actionQueue.value.length === 0) return
    isExecutingQueue.value = true

    addLog(`━━━ 开始执行今日排程（共 ${actionQueue.value.length} 项）━━━`, 'info')

    const totalActions = actionQueue.value.length
    executedActions.value = []

    for (let i = 0; i < actionQueue.value.length; i++) {
      if (gameOver.value) break

      const action = actionQueue.value[i]
      const modifiers = calculateActionModifiers(i, totalActions)

      addLog(`▶ 第 ${i + 1}/${totalActions} 项：${action.icon} ${action.name}`, 'info')
      executeActionWithModifier(action.type, modifiers)
      executedActions.value.push({ ...action, index: i + 1 })

      await new Promise(resolve => setTimeout(resolve, 600))
    }

    if (!gameOver.value) {
      addLog(`━━━ 今日排程执行完毕 ━━━`, 'success')
    }

    isExecutingQueue.value = false
    actionQueue.value = []
  }

  function generateNightSummary() {
    if (executedActions.value.length === 0) {
      addLog('🌙 你今日没有任何行动，在营地中蜷缩了一整天...', 'warning')
      return
    }

    const actionNames = executedActions.value.map(a => `${a.icon}${a.name}`).join(' → ')
    addLog(`📋 今日行动轨迹：${actionNames}`, 'info')

    const firstAction = executedActions.value[0]
    const lastAction = executedActions.value[executedActions.value.length - 1]

    if (firstAction.type === 'fire') {
      addLog('💭 你选择先生火取暖，今天的外出活动都很温暖。', 'success')
    } else if (firstAction.type === 'eat') {
      addLog('💭 早餐让你精力充沛，今天效率很高。', 'success')
    }

    if (lastAction.type === 'fire') {
      addLog('💭 睡前最后生了火，今晚应该能睡个安稳觉。', 'success')
      heat.value = Math.min(100, heat.value + 10)
      addLog('✨ 营火的余温额外带来 +10 热量！', 'success')
    } else if (lastAction.type === 'eat') {
      addLog('💭 睡前吃饱了肚子，夜里不会饿得发抖。', 'success')
      temperature.value = Math.min(100, temperature.value + 5)
      addLog('✨ 食物的余温额外带来 +5 体温！', 'success')
    }

    if (executedActions.value.length >= MAX_DAILY_ACTIONS) {
      addLog('💭 你今天忙碌了一整天，疲惫但充实。', 'info')
    }

    const hasFireInDay = executedActions.value.some(a => a.type === 'fire')
    const hasHuntAfterCraft = executedActions.value.some((a, i) =>
      a.type === 'hunt' && executedActions.value.slice(0, i).some(b => b.type === 'craft')
    )

    if (hasHuntAfterCraft) {
      addLog('💭 手持工具狩猎的策略非常明智！', 'success')
    }

    if (!hasFireInDay && executedActions.value.length > 1) {
      addLog('💭 今天没有生火，夜里可能会很难熬...', 'warning')
    }
  }

  function startNightCycle() {
    addLog(`🌙 夜幕降临，第 ${dayCount.value} 天结束`, 'info')

    generateNightSummary()

    nightConsumptionTimer = setInterval(() => {
      consumeHeat()
    }, 1000)

    if (Math.random() < BLIZZARD_CHANCE) {
      triggerBlizzard()
    }
  }

  function startDayCycle() {
    dayCount.value++
    addLog(`☀️ 天亮了，第 ${dayCount.value} 天开始。规划你的行动吧！`, 'success')
    isBlizzard.value = false
    executedActions.value = []
    actionQueue.value = []
    if (nightConsumptionTimer) {
      clearInterval(nightConsumptionTimer)
      nightConsumptionTimer = null
    }
  }

  async function toggleDayNight() {
    if (isDay.value && actionQueue.value.length > 0 && !isExecutingQueue.value) {
      await executeQueue()
    }

    isDay.value = !isDay.value
    if (isDay.value) {
      startDayCycle()
    } else {
      startNightCycle()
    }
  }

  function triggerBlizzard() {
    isBlizzard.value = true
    addLog('⚠️ 暴风雪来袭！所有消耗加倍！', 'danger')
  }

  function chopWood() {
    addToQueue('chop')
  }

  function hunt() {
    addToQueue('hunt')
  }

  function makeTools() {
    addToQueue('craft')
  }

  function makeFire() {
    addToQueue('fire')
  }

  function eatFood() {
    addToQueue('eat')
  }

  function startTimers() {
    dayNightTimer = setInterval(async () => {
      await toggleDayNight()
    }, isDay.value ? DAY_DURATION : NIGHT_DURATION)

    autoSaveTimer = setInterval(() => {
      saveGame('auto')
    }, 10000)
  }

  function stopTimers() {
    if (dayNightTimer) {
      clearInterval(dayNightTimer)
      dayNightTimer = null
    }
    if (nightConsumptionTimer) {
      clearInterval(nightConsumptionTimer)
      nightConsumptionTimer = null
    }
    if (autoSaveTimer) {
      clearInterval(autoSaveTimer)
      autoSaveTimer = null
    }
  }

  function saveGame(slot = 'manual') {
    const gameState = {
      temperature: temperature.value,
      heat: heat.value,
      wood: wood.value,
      food: food.value,
      hide: hide.value,
      tools: tools.value,
      isDay: isDay.value,
      dayCount: dayCount.value,
      isBlizzard: isBlizzard.value,
      actionQueue: actionQueue.value,
      executedActions: executedActions.value,
      savedAt: Date.now()
    }
    localStorage.setItem(`snowSurvival_${slot}`, JSON.stringify(gameState))
    addLog(`游戏已保存到存档位：${slot === 'auto' ? '自动存档' : slot}`, 'info')
  }

  function loadGame(slot = 'auto') {
    const saved = localStorage.getItem(`snowSurvival_${slot}`)
    if (!saved) {
      addLog('没有找到存档', 'warning')
      return false
    }

    try {
      const gameState = JSON.parse(saved)
      temperature.value = gameState.temperature
      heat.value = gameState.heat
      wood.value = gameState.wood
      food.value = gameState.food
      hide.value = gameState.hide
      tools.value = gameState.tools
      isDay.value = gameState.isDay
      dayCount.value = gameState.dayCount
      isBlizzard.value = gameState.isBlizzard
      actionQueue.value = gameState.actionQueue || []
      executedActions.value = gameState.executedActions || []
      gameOver.value = false
      gameOverReason.value = ''
      actionLog.value = []

      stopTimers()
      startTimers()

      if (!isDay.value) {
        startNightCycle()
      }

      addLog(`成功加载存档：${slot === 'auto' ? '自动存档' : slot}`, 'success')
      return true
    } catch (e) {
      addLog('存档损坏，无法加载', 'danger')
      return false
    }
  }

  function getSaveSlots() {
    const slots = []
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (key.startsWith('snowSurvival_')) {
        const slotName = key.replace('snowSurvival_', '')
        try {
          const data = JSON.parse(localStorage.getItem(key))
          slots.push({
            name: slotName,
            dayCount: data.dayCount,
            savedAt: data.savedAt
          })
        } catch (e) {}
      }
    }
    return slots
  }

  function deleteSave(slot) {
    localStorage.removeItem(`snowSurvival_${slot}`)
    addLog(`已删除存档：${slot}`, 'info')
  }

  function restartGame() {
    temperature.value = 80
    heat.value = 50
    wood.value = 10
    food.value = 5
    hide.value = 0
    tools.value = 0
    isDay.value = true
    dayCount.value = 1
    isBlizzard.value = false
    gameOver.value = false
    gameOverReason.value = ''
    actionLog.value = []
    actionQueue.value = []
    executedActions.value = []
    isExecutingQueue.value = false

    stopTimers()
    startTimers()

    addLog('🌟 新游戏开始！每天最多 4 个行动，排程顺序会影响效果哦~', 'success')
  }

  onMounted(() => {
    startTimers()
    addLog('欢迎来到雪地生存！每天最多 4 个行动，注意排程顺序！', 'info')
    addLog('💡 小贴士：先生火/进食可以让后续行动更轻松高效', 'info')
  })

  onUnmounted(() => {
    stopTimers()
  })

  return {
    temperature,
    heat,
    wood,
    food,
    hide,
    tools,
    isDay,
    isNight,
    dayCount,
    isBlizzard,
    gameOver,
    gameOverReason,
    actionLog,
    isDanger,
    canMakeFire,
    canHunt,
    canCraftTools,
    huntSuccessRate,
    MAX_DAILY_ACTIONS,
    actionQueue,
    executedActions,
    remainingSlots,
    queueFull,
    isExecutingQueue,
    chopWood,
    hunt,
    makeTools,
    makeFire,
    eatFood,
    addToQueue,
    removeFromQueue,
    moveQueueItem,
    clearQueue,
    executeQueue,
    saveGame,
    loadGame,
    getSaveSlots,
    deleteSave,
    restartGame,
    toggleDayNight
  }
}
