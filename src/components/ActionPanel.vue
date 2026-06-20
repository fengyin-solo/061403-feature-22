<template>
  <div class="action-panel">
    <h3 class="panel-title">🎯 行动排程</h3>

    <div class="slots-indicator">
      <span class="slots-label">今日行动槽</span>
      <div class="slots-dots">
        <span
          v-for="i in maxSlots"
          :key="i"
          class="slot-dot"
          :class="{ filled: i <= (maxSlots - remainingSlots), active: i === (maxSlots - remainingSlots + 1) }"
        ></span>
      </div>
      <span class="slots-count">{{ maxSlots - remainingSlots }} / {{ maxSlots }}</span>
    </div>

    <div v-if="isNight" class="night-warning">
      <span>🌙 夜晚无法外出活动，请保持温暖！</span>
    </div>

    <div v-if="actionQueue.length > 0" class="queue-section">
      <div class="queue-header">
        <span class="queue-title">📋 今日排程</span>
        <div class="queue-actions">
          <button
            v-if="actionQueue.length > 1"
            class="mini-btn"
            :disabled="isExecuting"
            @click="$emit('shuffle')"
            title="随机调整顺序"
          >🔀</button>
          <button
            class="mini-btn danger"
            :disabled="isExecuting"
            @click="$emit('clearQueue')"
            title="清空排程"
          >🗑️</button>
        </div>
      </div>
      <div class="queue-list">
        <div
          v-for="(action, index) in actionQueue"
          :key="action.id"
          class="queue-item"
          :class="{ executing: isExecuting && currentExecutingIndex === index }"
        >
          <span class="queue-order">{{ index + 1 }}</span>
          <span class="queue-icon">{{ action.icon }}</span>
          <span class="queue-name">{{ action.name }}</span>
          <div class="queue-controls" v-if="!isExecuting">
            <button
              class="ctrl-btn"
              :disabled="index === 0"
              @click="$emit('moveUp', index)"
              title="上移"
            >▲</button>
            <button
              class="ctrl-btn"
              :disabled="index === actionQueue.length - 1"
              @click="$emit('moveDown', index)"
              title="下移"
            >▼</button>
            <button
              class="ctrl-btn remove"
              @click="$emit('removeFromQueue', index)"
              title="移除"
            >✕</button>
          </div>
        </div>
      </div>
      <div class="queue-hints">
        <div class="hint-item" v-if="hasFireBeforeSomeAction">
          🔥 <em>先烤暖 →</em> 后续行动体温消耗 -30%，额外+2热量
        </div>
        <div class="hint-item" v-if="hasEatBeforeSomeAction">
          🍖 <em>先吃饱 →</em> 后续行动收益 +25%
        </div>
        <div class="hint-item" v-if="hasCraftBeforeHunt">
          🔨 <em>先造工具 →</em> 狩猎成功率 +20%
        </div>
        <div class="hint-item" v-if="hasChopBeforeCraft">
          🪓 <em>先备木料 →</em> 制作工具收益 +15%
        </div>
        <div class="hint-item warning" v-if="actionQueue.length >= 3">
          ⚠️ <em>第3项起 →</em> 体力下降，消耗 +15%
        </div>
      </div>
      <button
        class="execute-btn"
        :disabled="isExecuting || isNight || gameOver"
        @click="$emit('executeQueue')"
      >
        <span v-if="isExecuting">⏳ 执行中...</span>
        <span v-else>▶️ 立即执行排程</span>
      </button>
    </div>
    <div v-else class="empty-queue" v-show="isDay">
      <span class="empty-icon">📝</span>
      <span>点击下方按钮添加今日行动</span>
    </div>

    <div class="actions-grid">
      <button
        class="action-btn"
        :class="{ disabled: isNight || gameOver || queueFull || isExecuting }"
        @click="$emit('chop')"
      >
        <span class="btn-icon">🪓</span>
        <span class="btn-text">砍柴</span>
        <span class="btn-cost">-5 体温</span>
      </button>
      <button
        class="action-btn"
        :class="{ disabled: isNight || gameOver || queueFull || isExecuting || !canHunt }"
        @click="$emit('hunt')"
      >
        <span class="btn-icon">🏹</span>
        <span class="btn-text">狩猎</span>
        <span class="btn-cost">-8 体温</span>
        <span class="btn-hint">成功率: {{ Math.round(huntRate * 100) }}%</span>
      </button>
      <button
        class="action-btn"
        :class="{ disabled: isNight || gameOver || queueFull || isExecuting || !canCraft }"
        @click="$emit('craft')"
      >
        <span class="btn-icon">🔨</span>
        <span class="btn-text">制作工具</span>
        <span class="btn-cost">-6 体温</span>
        <span class="btn-hint">需要: 2🪵 + 1🦊</span>
      </button>
      <button
        class="action-btn fire-btn"
        :class="{ disabled: !canFire || gameOver || queueFull || isExecuting }"
        @click="$emit('fire')"
      >
        <span class="btn-icon">🔥</span>
        <span class="btn-text">生火</span>
        <span class="btn-cost">-3 木头</span>
        <span class="btn-hint">+25~45 热量</span>
      </button>
      <button
        class="action-btn food-btn"
        :class="{ disabled: food <= 0 || gameOver || queueFull || isExecuting }"
        @click="$emit('eat')"
      >
        <span class="btn-icon">🍖</span>
        <span class="btn-text">进食</span>
        <span class="btn-cost">-1 食物</span>
        <span class="btn-hint">+5~15 体温</span>
      </button>
    </div>

    <div class="strategy-tips" v-if="isDay && actionQueue.length === 0">
      <div class="tips-title">💡 策略建议</div>
      <ul class="tips-list">
        <li>🔥 先生火 → 后续行动更温暖</li>
        <li>🍖 先吃饱 → 收获更多资源</li>
        <li>🔨→🏹 先造工具再狩猎 → 成功率更高</li>
        <li>🔥 睡前生火 → 夜里额外+10热量</li>
      </ul>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  isNight: { type: Boolean, default: false },
  gameOver: { type: Boolean, default: false },
  canFire: { type: Boolean, default: false },
  canCraft: { type: Boolean, default: false },
  canHunt: { type: Boolean, default: false },
  huntRate: { type: Number, default: 0.3 },
  food: { type: Number, default: 0 },
  actionQueue: { type: Array, default: () => [] },
  maxSlots: { type: Number, default: 4 },
  remainingSlots: { type: Number, default: 4 },
  isExecuting: { type: Boolean, default: false },
  currentExecutingIndex: { type: Number, default: -1 }
})

defineEmits([
  'chop', 'hunt', 'craft', 'fire', 'eat',
  'removeFromQueue', 'moveUp', 'moveDown',
  'clearQueue', 'shuffle', 'executeQueue'
])

const queueFull = computed(() => props.remainingSlots <= 0)

const hasFireBeforeSomeAction = computed(() => {
  const idx = props.actionQueue.findIndex(a => a.type === 'fire')
  return idx !== -1 && idx < props.actionQueue.length - 1
})

const hasEatBeforeSomeAction = computed(() => {
  const idx = props.actionQueue.findIndex(a => a.type === 'eat')
  return idx !== -1 && idx < props.actionQueue.length - 1
})

const hasCraftBeforeHunt = computed(() => {
  const craftIdx = props.actionQueue.findIndex(a => a.type === 'craft')
  const huntIdx = props.actionQueue.findIndex(a => a.type === 'hunt')
  return craftIdx !== -1 && huntIdx !== -1 && craftIdx < huntIdx
})

const hasChopBeforeCraft = computed(() => {
  const chopIdx = props.actionQueue.findIndex(a => a.type === 'chop')
  const craftIdx = props.actionQueue.findIndex(a => a.type === 'craft')
  return chopIdx !== -1 && craftIdx !== -1 && chopIdx < craftIdx
})
</script>

<style scoped>
.action-panel {
  background: rgba(255, 255, 255, 0.1);
  border-radius: 15px;
  padding: 20px;
  backdrop-filter: blur(10px);
  border: 2px solid rgba(255, 255, 255, 0.2);
}

.panel-title {
  color: white;
  font-size: 18px;
  margin-bottom: 15px;
  text-align: center;
  text-shadow: 2px 2px 4px rgba(0, 0, 0, 0.5);
}

.slots-indicator {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  margin-bottom: 15px;
  padding: 8px 12px;
  background: rgba(0, 0, 0, 0.2);
  border-radius: 10px;
}

.slots-label {
  color: rgba(255, 255, 255, 0.7);
  font-size: 12px;
}

.slots-dots {
  display: flex;
  gap: 6px;
}

.slot-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  border: 2px solid rgba(255, 255, 255, 0.3);
  transition: all 0.3s ease;
}

.slot-dot.filled {
  background: linear-gradient(135deg, #ffd700, #ff9500);
  border-color: #ffd700;
  box-shadow: 0 0 8px rgba(255, 215, 0, 0.5);
}

.slot-dot.active {
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.2); }
}

.slots-count {
  color: #ffd700;
  font-size: 12px;
  font-weight: bold;
}

.night-warning {
  background: rgba(50, 50, 100, 0.8);
  border: 1px solid rgba(100, 100, 200, 0.5);
  border-radius: 10px;
  padding: 10px;
  margin-bottom: 15px;
  text-align: center;
  color: #a0c4ff;
  font-size: 14px;
}

.queue-section {
  margin-bottom: 15px;
  padding: 12px;
  background: rgba(0, 0, 0, 0.25);
  border-radius: 12px;
  border: 1px solid rgba(255, 215, 0, 0.2);
}

.queue-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.queue-title {
  color: #ffd700;
  font-size: 14px;
  font-weight: bold;
}

.queue-actions {
  display: flex;
  gap: 6px;
}

.mini-btn {
  padding: 4px 8px;
  background: rgba(255, 255, 255, 0.15);
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 6px;
  color: white;
  cursor: pointer;
  font-size: 12px;
  transition: all 0.2s;
}

.mini-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.25);
}

.mini-btn.danger:hover:not(:disabled) {
  background: rgba(231, 76, 60, 0.5);
  border-color: rgba(231, 76, 60, 0.7);
}

.mini-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.queue-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.queue-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  background: rgba(255, 255, 255, 0.08);
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  transition: all 0.3s ease;
}

.queue-item.executing {
  background: rgba(255, 215, 0, 0.15);
  border-color: rgba(255, 215, 0, 0.5);
  animation: executingGlow 1s infinite alternate;
}

@keyframes executingGlow {
  from { box-shadow: 0 0 5px rgba(255, 215, 0, 0.3); }
  to { box-shadow: 0 0 15px rgba(255, 215, 0, 0.6); }
}

.queue-order {
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea, #764ba2);
  border-radius: 50%;
  color: white;
  font-size: 11px;
  font-weight: bold;
  flex-shrink: 0;
}

.queue-icon {
  font-size: 20px;
  flex-shrink: 0;
}

.queue-name {
  color: white;
  font-size: 13px;
  flex: 1;
}

.queue-controls {
  display: flex;
  gap: 3px;
}

.ctrl-btn {
  width: 22px;
  height: 22px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: 5px;
  color: white;
  cursor: pointer;
  font-size: 10px;
  transition: all 0.2s;
  padding: 0;
}

.ctrl-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.25);
}

.ctrl-btn:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.ctrl-btn.remove:hover {
  background: rgba(231, 76, 60, 0.5);
  border-color: rgba(231, 76, 60, 0.7);
}

.queue-hints {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed rgba(255, 255, 255, 0.15);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.hint-item {
  font-size: 11px;
  color: #90EE90;
  padding: 4px 8px;
  background: rgba(46, 204, 113, 0.1);
  border-radius: 5px;
  border-left: 2px solid rgba(46, 204, 113, 0.5);
}

.hint-item em {
  font-style: normal;
  color: #98FB98;
  font-weight: bold;
}

.hint-item.warning {
  color: #FFB347;
  background: rgba(243, 156, 18, 0.1);
  border-left-color: rgba(243, 156, 18, 0.5);
}

.hint-item.warning em {
  color: #FFCC80;
}

.execute-btn {
  width: 100%;
  margin-top: 12px;
  padding: 10px 16px;
  background: linear-gradient(135deg, #11998e, #38ef7d);
  border: none;
  border-radius: 10px;
  color: white;
  font-size: 14px;
  font-weight: bold;
  cursor: pointer;
  transition: all 0.3s ease;
  box-shadow: 0 4px 15px rgba(17, 153, 142, 0.4);
}

.execute-btn:hover:not(:disabled) {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(17, 153, 142, 0.5);
}

.execute-btn:active:not(:disabled) {
  transform: translateY(0);
}

.execute-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
  box-shadow: none;
}

.empty-queue {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 15px;
  margin-bottom: 15px;
  background: rgba(255, 255, 255, 0.05);
  border-radius: 10px;
  border: 2px dashed rgba(255, 255, 255, 0.2);
  color: rgba(255, 255, 255, 0.6);
  font-size: 13px;
}

.empty-icon {
  font-size: 28px;
  opacity: 0.6;
}

.actions-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.action-btn {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 15px 10px;
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0.05));
  border: 2px solid rgba(255, 255, 255, 0.3);
  border-radius: 12px;
  color: white;
  cursor: pointer;
  transition: all 0.2s ease;
  font-family: inherit;
}

.action-btn:hover:not(.disabled) {
  transform: translateY(-3px);
  background: linear-gradient(135deg, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0.1));
  box-shadow: 0 5px 20px rgba(0, 0, 0, 0.3);
}

.action-btn:active:not(.disabled) {
  transform: translateY(-1px);
}

.action-btn.disabled {
  opacity: 0.5;
  cursor: not-allowed;
  filter: grayscale(0.5);
}

.fire-btn:not(.disabled) {
  border-color: rgba(255, 100, 50, 0.6);
  background: linear-gradient(135deg, rgba(255, 100, 50, 0.3), rgba(255, 50, 0, 0.1));
}

.fire-btn:hover:not(.disabled) {
  box-shadow: 0 5px 20px rgba(255, 100, 50, 0.4);
}

.food-btn:not(.disabled) {
  border-color: rgba(50, 200, 100, 0.6);
  background: linear-gradient(135deg, rgba(50, 200, 100, 0.3), rgba(0, 150, 50, 0.1));
}

.food-btn:hover:not(.disabled) {
  box-shadow: 0 5px 20px rgba(50, 200, 100, 0.4);
}

.btn-icon {
  font-size: 28px;
}

.btn-text {
  font-size: 14px;
  font-weight: bold;
}

.btn-cost {
  font-size: 11px;
  color: rgba(255, 150, 150, 0.9);
}

.btn-hint {
  font-size: 10px;
  color: rgba(255, 255, 255, 0.6);
}

.strategy-tips {
  margin-top: 15px;
  padding: 12px;
  background: rgba(100, 100, 200, 0.15);
  border-radius: 10px;
  border: 1px solid rgba(100, 100, 200, 0.3);
}

.tips-title {
  color: #a0c4ff;
  font-size: 13px;
  font-weight: bold;
  margin-bottom: 8px;
}

.tips-list {
  margin: 0;
  padding-left: 16px;
  color: rgba(255, 255, 255, 0.75);
  font-size: 11px;
  line-height: 1.8;
}
</style>
