const gameBoard = document.querySelector('#memoryGame');
const movesDisplay = document.querySelector('#moves');
const pairsDisplay = document.querySelector('#pairs');
const pairTotalDisplay = document.querySelector('#pairTotal');
const livesDisplay = document.querySelector('#lives');
const message = document.querySelector('#message');
const restartButton = document.querySelector('#restart');
const subtitle = document.querySelector('#subtitle');
const levelChips = [...document.querySelectorAll('.level-chip')];
const bossPanel = document.querySelector('#bossPanel');
const bossArt = document.querySelector('#bossArt');
const bossName = document.querySelector('#bossName');
const bossHpText = document.querySelector('#bossHpText');
const bossHpBar = document.querySelector('#bossHpBar');
const bossStatus = document.querySelector('#bossStatus');
const bossTimerText = document.querySelector('#bossTimerText');
const bossTimerBar = document.querySelector('#bossTimerBar');
const statusSlots = document.querySelector('#statusSlots');
const skillEffect = document.querySelector('#skillEffect');

const SYMBOLS = [
  ['coroa','👑'], ['espada','⚔️'], ['escudo','🛡️'], ['arco','🏹'],
  ['dragao','🐉'], ['castelo','🏰'], ['pocao','🧪'], ['chave','🗝️'],
  ['cavaleiro','🛡️‍🗡️'], ['fogo','🔥'], ['livro','📜'], ['gema','💎']
];

let level = 1;
let lives = 3;
let moves = 0;
let pairs = 0;
let totalRunMoves = 0;
let totalRunPairs = 0;
let pairGoal = 6;
let bossHP = 12;
const bossMaxHP = 12;
let bossErrors = 0;
let firstCard = null;
let secondCard = null;
let lockBoard = false;
let gameOver = false;
let transitionTimer = null;
const BOSS_ATTACK_SECONDS = 25;
const BOSS_SHUFFLE_COOLDOWN_MS = 40000;
let lastBossShuffleAt = 0;
const SKILLS = {
  espada: { icon: '⚔️', name: 'Ataque duplo', description: 'Permite realizar duas tentativas completas de combinação. Se errar as duas, perde no máximo 1 coração no total.', effect: '⚔️ ATAQUE DUPLO!', className: 'effect-sword' },
  escudo: { icon: '🛡️', name: 'Defesa', description: 'Bloqueia o próximo dano que você receber, em qualquer nível — inclusive um ataque do Boss.', effect: '🛡️ ESCUDO ATIVADO!', className: 'effect-shield' },
  arco: { icon: '🏹', name: 'Flecha certeira', description: 'Na próxima carta que você virar, a flecha encontra automaticamente o par correspondente.', effect: '🏹 FLECHA CERTEIRA!', className: 'effect-bow' }
};
let inventory = [];
let swordAttemptsLeft = 0;
let swordDamageTaken = false;
let shieldActive = false;
let bowActive = false;
let bossSecondsLeft = BOSS_ATTACK_SECONDS;
let bossTimerInterval = null;
let bossIntroTimer = null;

function maxLivesForLevel(stage) {
  return stage === 1 ? 5 : (stage === 2 ? 7 : 10);
}

function updateStatus() {
  movesDisplay.textContent = moves;
  pairsDisplay.textContent = pairs;
  pairTotalDisplay.textContent = pairGoal;
  const maxLives = maxLivesForLevel(level);
  livesDisplay.textContent = '❤️'.repeat(lives) + '🖤'.repeat(Math.max(0, maxLives - lives));
  livesDisplay.setAttribute('aria-label', `${lives} vidas restantes`);
}
function updateLevelTrack() {
  levelChips.forEach((chip, i) => chip.classList.toggle('active', i === level - 1));
}
function updateBoss() {
  bossHpText.textContent = `HP ${bossHP}/${bossMaxHP}`;
  bossHpBar.style.width = `${Math.max(0, bossHP / bossMaxHP * 100)}%`;
}
function stopBossTimer() {
  if (bossTimerInterval) {
    clearInterval(bossTimerInterval);
    bossTimerInterval = null;
  }
}
function updateBossTimerDisplay() {
  bossTimerText.textContent = `Ataque em: ${bossSecondsLeft}s`;
  bossTimerBar.style.width = `${bossSecondsLeft / BOSS_ATTACK_SECONDS * 100}%`;
}
function canBossShuffle() {
  return Date.now() - lastBossShuffleAt >= BOSS_SHUFFLE_COOLDOWN_MS;
}
function shuffleUnmatchedCards() {
  // Mantém cada carta já encontrada exatamente no seu espaço.
  // Apenas as cartas ainda não combinadas trocam entre si.
  if (!canBossShuffle()) return false;
  lastBossShuffleAt = Date.now();
  const cards = [...gameBoard.children];
  const openSlots = cards
    .map((card, index) => ({ card, index }))
    .filter(slot => !slot.card.classList.contains('matched'));

  const shuffledCards = shuffleArray(openSlots.map(slot => slot.card));

  // Define a ordem de todas as cartas para que os pares encontrados
  // permaneçam fixos e visíveis durante o embaralhamento.
  cards.forEach((card, index) => {
    if (card.classList.contains('matched')) {
      card.style.order = index;
    }
  });

  openSlots.forEach((slot, index) => {
    const card = shuffledCards[index];
    card.style.order = slot.index;
    card.classList.remove('boss-shuffle');
    void card.offsetWidth;
    card.classList.add('boss-shuffle');
  });
  return true;
}
function bossRandomAttack() {
  // O temporizador escolhe um entre dois ataques; embaralhar nunca altera o HP do Boss.
  const attack = Math.random() < 0.5 ? 'damage' : 'shuffle';
  if (attack === 'damage') {
    const blocked = applyDamage();
    updateStatus();
    bossStatus.textContent = blocked ? 'O escudo absorveu a baforada do dragão!' : 'O dragão lançou uma baforada! Você perdeu 1 coração.';
    message.textContent = blocked ? 'Seu escudo protegeu você do ataque do dragão!' : 'A baforada do dragão acertou!';
    if (lives <= 0) {
      gameOver = true;
      stopBossTimer();
      message.textContent = 'Derrota! O dragão esgotou suas vidas. Reinicie a jornada.';
      bossStatus.textContent = 'O Dragão Ancestral venceu!';
      return;
    }
  } else {
    shuffleUnmatchedCards();
    bossStatus.textContent = 'O dragão bateu as asas e embaralhou as cartas!';
    message.textContent = 'Ataque aleatório: o dragão mudou a posição das cartas!';
  }
}
function startBossTimer() {
  stopBossTimer();
  bossSecondsLeft = BOSS_ATTACK_SECONDS;
  lastBossShuffleAt = Date.now() - BOSS_SHUFFLE_COOLDOWN_MS;
  updateBossTimerDisplay();
  bossTimerInterval = setInterval(() => {
    if (level !== 3 || gameOver) {
      stopBossTimer();
      return;
    }
    bossSecondsLeft--;
    updateBossTimerDisplay();
    if (bossSecondsLeft <= 0) {
      bossRandomAttack();
      if (gameOver) return;
      bossSecondsLeft = BOSS_ATTACK_SECONDS;
      updateBossTimerDisplay();
    }
  }, 1000);
}

function showSkillEffect(key) {
  const skill = SKILLS[key];
  if (!skill) return;
  skillEffect.textContent = skill.effect;
  skillEffect.className = `skill-effect ${skill.className} show`;
  clearTimeout(showSkillEffect.timer);
  showSkillEffect.timer = setTimeout(() => { skillEffect.className = 'skill-effect'; }, 1100);
}
function renderInventory() {
  const slots = [...statusSlots.children];
  slots.forEach((slot, index) => {
    const key = inventory[index];
    slot.className = 'status-slot';
    slot.disabled = !key;
    slot.textContent = key ? SKILLS[key].icon : '';
    slot.title = key ? `${SKILLS[key].name}: ${SKILLS[key].description}` : 'Espaço vazio';
    slot.setAttribute('aria-label', slot.title);
    if (key) slot.classList.add('occupied');
  });
}
function collectSkill(key) {
  if (!SKILLS[key]) return;
  if (inventory.length >= 5) {
    message.textContent = 'Seus cinco espaços de status estão ocupados!';
    return;
  }
  inventory.push(key);
  renderInventory();
  const slot = statusSlots.children[inventory.length - 1];
  slot.classList.add('skill-gained');
  message.textContent = `Você encontrou um par e ganhou ${SKILLS[key].name}!`;
}
function activateSkill(index) {
  const key = inventory[index];
  if (!key || gameOver || lockBoard) return;
  inventory.splice(index, 1);
  renderInventory();
  showSkillEffect(key);
  if (key === 'espada') {
    swordAttemptsLeft += 2;
    swordDamageTaken = false;
  } else if (key === 'escudo') {
    shieldActive = true;
    document.body.classList.add('shield-ready');
  } else if (key === 'arco') {
    bowActive = true;
  }
}
function applyDamage() {
  if (shieldActive) {
    shieldActive = false;
    document.body.classList.remove('shield-ready');
    showSkillEffect('escudo');
    return true;
  }
  if (swordAttemptsLeft > 0) {
    if (swordDamageTaken) return false;
    swordDamageTaken = true;
  }
  lives = Math.max(0, lives - 1);
  return false;
}
function completeSwordAttempt() {
  if (swordAttemptsLeft <= 0) return;
  swordAttemptsLeft--;
  if (swordAttemptsLeft === 0) swordDamageTaken = false;
}
function useBowOnFirstCard(card) {
  if (!bowActive) return false;
  bowActive = false;
  const match = [...gameBoard.querySelectorAll('.memory-card')].find(other =>
    other !== card && other.dataset.card === card.dataset.card &&
    !other.classList.contains('matched') && !other.classList.contains('flip'));
  if (!match) return false;
  showSkillEffect('arco');
  match.classList.add('flip');
  secondCard = match;
  lockBoard = true;
  moves++;
  totalRunMoves++;
  updateStatus();
  handleMatch();
  return true;
}

function makeCard(key, symbol) {
  const card = document.createElement('button');
  card.className = 'memory-card';
  card.type = 'button';
  card.dataset.card = key;
  card.setAttribute('aria-label', 'Carta misteriosa');
  card.innerHTML = `<span class="front-face">${symbol}</span><span class="back-face">⚜</span>`;
  return card;
}
function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function buildBoard(pairCount) {
  gameBoard.innerHTML = '';
  const chosen = SYMBOLS.slice(0, pairCount);
  const deck = shuffleArray(chosen.flatMap(([key, symbol]) => [
    { key, symbol }, { key, symbol }
  ]));
  deck.forEach(item => gameBoard.appendChild(makeCard(item.key, item.symbol)));
}
function resetTurn() {
  firstCard = null;
  secondCard = null;
  lockBoard = false;
}
function setMatched(cardA, cardB) {
  [cardA, cardB].forEach(card => {
    card.classList.add('flip', 'matched');
    card.disabled = true;
  });
}
function flipCard() {
  if (gameOver || lockBoard || this === firstCard || this.classList.contains('matched') || this.classList.contains('flip')) return;
  this.classList.add('flip');
  if (!firstCard) {
    firstCard = this;
    if (useBowOnFirstCard(this)) return;
    return;
  }
  secondCard = this;
  lockBoard = true;
  moves++;
  totalRunMoves++;
  updateStatus();
  if (firstCard.dataset.card === secondCard.dataset.card) {
    handleMatch();
  } else {
    handleMismatch();
  }
}

function calculateFinalScore() {
  return Math.max(0, 5000 + totalRunPairs * 100 + lives * 150 - totalRunMoves * 35);
}
function loadBestRuns() {
  try {
    const saved = JSON.parse(localStorage.getItem('reinoDasLendasBestRuns') || '[]');
    return Array.isArray(saved) ? saved.filter(run => run && Number.isFinite(run.score)) : [];
  } catch (error) {
    return [];
  }
}
function saveAndRenderBestRuns(score) {
  const runs = loadBestRuns();
  runs.push({ score, moves: totalRunMoves, lives, date: new Date().toLocaleDateString('pt-BR') });
  runs.sort((a, b) => b.score - a.score);
  const best = runs.slice(0, 5);
  try {
    localStorage.setItem('reinoDasLendasBestRuns', JSON.stringify(best));
  } catch (error) {}
  const list = document.querySelector('#bestRunsList');
  list.innerHTML = '';
  best.forEach((run, index) => {
    const item = document.createElement('li');
    item.innerHTML = `<span class="rank-position">${index + 1}º</span><span><strong>${run.score.toLocaleString('pt-BR')} pts</strong><small>${run.moves} movimentos · ${run.lives} ❤️ · ${run.date}</small></span>`;
    list.appendChild(item);
  });
  document.querySelector('#finalScore').textContent = `${score.toLocaleString('pt-BR')} pontos`;
  const modal = document.querySelector('#victoryModal');
  modal.classList.remove('hidden');
  modal.setAttribute('aria-hidden', 'false');
}
function hideVictoryScreen() {
  const modal = document.querySelector('#victoryModal');
  modal.classList.add('hidden');
  modal.setAttribute('aria-hidden', 'true');
}

function handleMatch() {
  setMatched(firstCard, secondCard);
  pairs++;
  totalRunPairs++;
  if (firstCard.dataset.card === 'espada') collectSkill('espada');
  else if (firstCard.dataset.card === 'escudo') collectSkill('escudo');
  else if (firstCard.dataset.card === 'arco') collectSkill('arco');
  completeSwordAttempt();
  if (level === 3) {
    bossHP = Math.max(0, bossHP - 1);
    updateBoss();
    bossStatus.textContent = 'O chefe recebeu dano!';
  } else {
    const maxLives = maxLivesForLevel(level);
    lives = Math.min(maxLives, lives + 1);
  }
  updateStatus();
  const won = pairs === pairGoal;
  if (won) {
    message.textContent = level === 1 ? 'Nível 1 concluído! Prepare-se para o próximo desafio...' :
      level === 2 ? 'Nível 2 concluído! O dragão está despertando...' :
      'VITÓRIA! O Boss foi derrotado. O reino está salvo!';
    if (level === 3) {
      gameOver = true;
      stopBossTimer();
      bossArt.textContent = '🐉';
      bossArt.classList.add('dragon-defeated');
      bossName.textContent = 'Boss derrotado';
      bossStatus.textContent = 'O reino está livre!';
      saveAndRenderBestRuns(calculateFinalScore());
      return;
    }
    lockBoard = true;
    transitionTimer = setTimeout(() => startLevel(level + 1, true), 1700);
    return;
  }
  message.textContent = level === 3 ? 'Acertou! Você causou 1 de dano ao Boss.' : 'Par encontrado! Você recuperou uma vida.';
  resetTurn();
}
function handleMismatch() {
  let damageBlocked = false;
  if (level === 3) {
    // Errar apenas provoca os poderes especiais; a vida só é perdida
    // quando o temporizador do ataque do Boss chega a zero.
    bossErrors++;
    bossStatus.textContent = 'O Boss prepara um ataque...';
  } else {
    damageBlocked = applyDamage();
    updateStatus();
    if (lives === 0) {
      message.textContent = 'Fim de jogo! Suas vidas acabaram. Reinicie a jornada.';
      gameOver = true;
      setTimeout(() => {
        if (firstCard) firstCard.classList.remove('flip');
        if (secondCard) secondCard.classList.remove('flip');
        resetTurn();
      }, 900);
      return;
    }
  }
  message.textContent = level === 3 ? 'Você errou! O próximo ataque do Boss continua se aproximando...' : (damageBlocked ? 'O escudo bloqueou o dano! Você está seguro neste movimento.' : (swordAttemptsLeft > 0 && swordDamageTaken ? 'O ataque foi absorvido pelo Ataque Duplo! Você ainda tem uma tentativa.' : 'Não foi dessa vez! Você perdeu uma vida.'));
  const a = firstCard, b = secondCard;
  setTimeout(() => {
    a.classList.remove('flip');
    b.classList.remove('flip');
    completeSwordAttempt();
    resetTurn();
    if (level === 3 && bossErrors % 2 === 0) bossSpecialMove();
    else if (!gameOver) message.textContent = 'Vire duas cartas para encontrar um par.';
  }, 850);
}
function bossSpecialMove() {
  // O movimento especial por erros respeita o mesmo intervalo mínimo do embaralhamento.
  const shuffled = shuffleUnmatchedCards();
  if (shuffled) {
    bossStatus.textContent = 'O Dragão Ancestral bateu as asas e embaralhou as cartas não encontradas!';
    message.textContent = 'O dragão embaralhou apenas as cartas restantes. Seus pares encontrados continuam garantidos!';
  } else {
    bossStatus.textContent = 'O dragão tentou embaralhar, mas ainda está se recuperando!';
    message.textContent = 'O dragão não pode embaralhar novamente tão cedo.';
  }
}
function startLevel(nextLevel, preserveRun = false) {
  level = nextLevel;
  moves = 0;
  pairs = 0;
  bossErrors = 0;
  firstCard = null;
  secondCard = null;
  lockBoard = false;
  gameOver = false;
  if (!preserveRun) {
    inventory = [];
    swordAttemptsLeft = 0;
    swordDamageTaken = false;
    shieldActive = false;
    bowActive = false;
    document.body.classList.remove('shield-ready');
  }
  renderInventory();
  if (level !== 3) stopBossTimer();
  if (level === 1) {
    lives = maxLivesForLevel(1); pairGoal = 6;
    subtitle.textContent = 'Nível 1 — encontre 6 pares para avançar.';
    bossPanel.classList.add('hidden');
  } else if (level === 2) {
    lives = maxLivesForLevel(2); pairGoal = 12;
    subtitle.textContent = 'Nível 2 — encontre 12 pares. O desafio ficou maior!';
    bossPanel.classList.add('hidden');
  } else {
    lives = maxLivesForLevel(3); pairGoal = 12; bossHP = bossMaxHP;
    subtitle.textContent = 'Nível 3 — derrote o Boss encontrando os pares e sobrevivendo aos ataques!';
    bossPanel.classList.remove('hidden');
    bossArt.textContent = '🐉';
    bossArt.classList.remove('dragon-roar', 'dragon-defeated');
    void bossArt.offsetWidth;
    bossArt.classList.add('dragon-roar');
    bossName.textContent = 'Dragão Ancestral — BOSS';
    bossStatus.textContent = '🔥 O DRAGÃO ANCESTRAL DESPERTA! 🔥';
    updateBoss();
    bossPanel.classList.remove('boss-awaken');
    void bossPanel.offsetWidth;
    bossPanel.classList.add('boss-awaken');
    if (bossIntroTimer) clearTimeout(bossIntroTimer);
    bossIntroTimer = setTimeout(() => {
      bossArt.classList.remove('dragon-roar');
      bossStatus.textContent = 'O Dragão Ancestral protege o reino!';
    }, 2400);
    startBossTimer();
  }
  updateLevelTrack();
  updateStatus();
  buildBoard(pairGoal);
  message.textContent = level === 3 ? 'O Boss surgiu! Cada par causa 1 de dano.' : 'Vire duas cartas para encontrar um par.';
}
function restartGame() {
  if (transitionTimer) clearTimeout(transitionTimer);
  hideVictoryScreen();
  totalRunMoves = 0;
  totalRunPairs = 0;
  startLevel(1);
}
gameBoard.addEventListener('click', event => {
  const card = event.target.closest('.memory-card');
  if (card && gameBoard.contains(card)) flipCard.call(card);
});
restartButton.addEventListener('click', restartGame);
document.querySelector('#victoryRestart').addEventListener('click', restartGame);
document.querySelector('#victoryClose').addEventListener('click', hideVictoryScreen);
statusSlots.addEventListener('click', event => {
  const slot = event.target.closest('.status-slot');
  if (slot && statusSlots.contains(slot)) activateSkill([...statusSlots.children].indexOf(slot));
});
let holdDescriptionTimer = null;
statusSlots.addEventListener('pointerdown', event => {
  const slot = event.target.closest('.status-slot');
  if (!slot || slot.disabled) return;
  clearTimeout(holdDescriptionTimer);
  holdDescriptionTimer = setTimeout(() => {
    const key = inventory[[...statusSlots.children].indexOf(slot)];
    if (key) message.textContent = `${SKILLS[key].name}: ${SKILLS[key].description}`;
  }, 450);
});
['pointerup', 'pointerleave', 'pointercancel'].forEach(type => statusSlots.addEventListener(type, () => clearTimeout(holdDescriptionTimer)));
startLevel(1);
