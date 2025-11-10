import React, { useEffect, useRef, useState } from 'react';
import { Button, Card, Progress, Space, Typography, message } from 'antd';
import { TrophyOutlined, FireOutlined } from '@ant-design/icons';
import './game.css';

const { Title, Text } = Typography;

interface GameObject {
  x: number;
  y: number;
  size: number;
  value: number;
  type: 'gold' | 'diamond' | 'rock' | 'mystery';
  weight: number;
}

interface Hook {
  x: number;
  y: number;
  angle: number;
  length: number;
  speed: number;
  state: 'swinging' | 'extending' | 'retracting' | 'idle';
  hasObject: GameObject | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

const CyberpunkGoldMiner: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [target, setTarget] = useState(500);
  const [timeLeft, setTimeLeft] = useState(60);
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'paused' | 'levelComplete' | 'gameOver'>('menu');
  const [highScore, setHighScore] = useState(0);

  const gameRef = useRef({
    hook: {
      x: 400,
      y: 80,
      angle: 0,
      length: 50,
      speed: 0.03,
      state: 'swinging',
      hasObject: null
    } as Hook,
    objects: [] as GameObject[],
    particles: [] as Particle[],
    animationId: null as number | null,
    minerX: 400,
    glowIntensity: 0,
  });

  // 生成关卡物品
  const generateObjects = (levelNum: number) => {
    const objects: GameObject[] = [];
    const baseCount = 8 + levelNum * 2;

    for (let i = 0; i < baseCount; i++) {
      const types: Array<GameObject['type']> = ['gold', 'diamond', 'rock', 'mystery'];
      const weights = levelNum === 1 ? [0.5, 0.2, 0.2, 0.1] : [0.4, 0.25, 0.25, 0.1];

      let rand = Math.random();
      let type: GameObject['type'] = 'gold';
      let cumWeight = 0;

      for (let j = 0; j < types.length; j++) {
        cumWeight += weights[j];
        if (rand <= cumWeight) {
          type = types[j];
          break;
        }
      }

      const obj: GameObject = {
        x: 100 + Math.random() * 600,
        y: 200 + Math.random() * 300,
        size: type === 'diamond' ? 20 + Math.random() * 20 : 30 + Math.random() * 40,
        value: 0,
        type,
        weight: 0,
      };

      // 设置价值和重量
      switch (type) {
        case 'gold':
          obj.value = Math.floor(obj.size * 2);
          obj.weight = obj.size * 0.5;
          break;
        case 'diamond':
          obj.value = Math.floor(obj.size * 10);
          obj.weight = obj.size * 0.3;
          break;
        case 'rock':
          obj.value = 10;
          obj.weight = obj.size * 1.5;
          break;
        case 'mystery':
          obj.value = Math.random() > 0.5 ? 500 : -200;
          obj.weight = obj.size * 0.4;
          break;
      }

      // 确保物品不重叠
      let overlap = false;
      for (const other of objects) {
        const dist = Math.sqrt((obj.x - other.x) ** 2 + (obj.y - other.y) ** 2);
        if (dist < obj.size + other.size) {
          overlap = true;
          break;
        }
      }

      if (!overlap) {
        objects.push(obj);
      }
    }

    return objects;
  };

  // 创建粒子效果
  const createParticles = (x: number, y: number, color: string, count: number = 20) => {
    const particles: Particle[] = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.5) * 8,
        life: 1,
        color,
        size: 2 + Math.random() * 4,
      });
    }
    gameRef.current.particles.push(...particles);
  };

  // 绘制赛博朋克背景
  const drawBackground = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    // 渐变背景
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, '#0a0e27');
    gradient.addColorStop(0.5, '#1a1435');
    gradient.addColorStop(1, '#0f0820');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // 网格效果
    ctx.strokeStyle = 'rgba(0, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    for (let i = 0; i < width; i += 50) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, height);
      ctx.stroke();
    }
    for (let i = 0; i < height; i += 50) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(width, i);
      ctx.stroke();
    }

    // 扫描线效果
    const time = Date.now() * 0.001;
    for (let i = 0; i < 5; i++) {
      const y = ((time * 50 + i * 100) % height);
      ctx.fillStyle = 'rgba(0, 255, 255, 0.05)';
      ctx.fillRect(0, y, width, 2);
    }
  };

  // 绘制矿工
  const drawMiner = (ctx: CanvasRenderingContext2D, x: number, y: number) => {
    const glowIntensity = gameRef.current.glowIntensity;

    // 发光效果
    ctx.shadowBlur = 20 + glowIntensity * 10;
    ctx.shadowColor = '#00ffff';

    // 矿工身体 - 赛博朋克风格
    ctx.fillStyle = '#00ffff';
    ctx.fillRect(x - 15, y - 10, 30, 20);

    // 霓虹边框
    ctx.strokeStyle = '#ff00ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 15, y - 10, 30, 20);

    // 头部
    ctx.fillStyle = '#ff00ff';
    ctx.beginPath();
    ctx.arc(x, y - 20, 10, 0, Math.PI * 2);
    ctx.fill();

    // 眼睛发光
    ctx.fillStyle = '#00ff00';
    ctx.beginPath();
    ctx.arc(x - 4, y - 20, 2, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 20, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
  };

  // 绘制钩子
  const drawHook = (ctx: CanvasRenderingContext2D, hook: Hook) => {
    const endX = hook.x + Math.cos(hook.angle) * hook.length;
    const endY = hook.y + Math.sin(hook.angle) * hook.length;

    // 钩子线 - 霓虹效果
    ctx.strokeStyle = '#00ffff';
    ctx.lineWidth = 3;
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#00ffff';
    ctx.beginPath();
    ctx.moveTo(hook.x, hook.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // 钩子头
    ctx.fillStyle = '#ff00ff';
    ctx.shadowColor = '#ff00ff';
    ctx.beginPath();
    ctx.arc(endX, endY, 8, 0, Math.PI * 2);
    ctx.fill();

    // 内圈
    ctx.fillStyle = '#ffffff';
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.arc(endX, endY, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
  };

  // 绘制物品
  const drawObject = (ctx: CanvasRenderingContext2D, obj: GameObject) => {
    ctx.save();

    const time = Date.now() * 0.001;
    const pulse = Math.sin(time * 2) * 0.1 + 1;

    ctx.translate(obj.x, obj.y);

    let color = '#FFD700';
    let glowColor = '#FFD700';

    switch (obj.type) {
      case 'gold':
        color = '#FFD700';
        glowColor = '#FFA500';
        break;
      case 'diamond':
        color = '#00ffff';
        glowColor = '#00ffff';
        break;
      case 'rock':
        color = '#666666';
        glowColor = '#888888';
        break;
      case 'mystery':
        color = `hsl(${time * 100 % 360}, 100%, 50%)`;
        glowColor = color;
        break;
    }

    // 发光效果
    ctx.shadowBlur = 20 * pulse;
    ctx.shadowColor = glowColor;

    if (obj.type === 'diamond') {
      // 钻石形状
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -obj.size * 0.6);
      ctx.lineTo(obj.size * 0.5, 0);
      ctx.lineTo(0, obj.size * 0.6);
      ctx.lineTo(-obj.size * 0.5, 0);
      ctx.closePath();
      ctx.fill();

      // 内部细节
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (obj.type === 'mystery') {
      // 神秘盒子 - 旋转
      ctx.rotate(time);
      ctx.fillStyle = color;
      ctx.fillRect(-obj.size * 0.4, -obj.size * 0.4, obj.size * 0.8, obj.size * 0.8);

      // 问号
      ctx.fillStyle = '#000000';
      ctx.font = `${obj.size * 0.6}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 0);
    } else {
      // 金块或石头
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 0, obj.size * 0.5 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // 边框
      if (obj.type !== 'rock') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    ctx.shadowBlur = 0;
    ctx.restore();
  };

  // 绘制粒子
  const drawParticles = (ctx: CanvasRenderingContext2D) => {
    gameRef.current.particles.forEach((particle, index) => {
      ctx.fillStyle = particle.color;
      ctx.globalAlpha = particle.life;
      ctx.shadowBlur = 10;
      ctx.shadowColor = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fill();

      // 更新粒子
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += 0.2; // 重力
      particle.life -= 0.02;

      if (particle.life <= 0) {
        gameRef.current.particles.splice(index, 1);
      }
    });

    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  };

  // 游戏循环
  const gameLoop = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const hook = gameRef.current.hook;

    // 清空画布
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 绘制背景
    drawBackground(ctx, canvas.width, canvas.height);

    // 更新发光强度
    gameRef.current.glowIntensity = Math.sin(Date.now() * 0.005) * 0.5 + 0.5;

    // 绘制矿工
    drawMiner(ctx, gameRef.current.minerX, hook.y);

    // 绘制物品
    gameRef.current.objects.forEach(obj => drawObject(ctx, obj));

    // 绘制粒子
    drawParticles(ctx);

    // 绘制钩子
    drawHook(ctx, hook);

    // 更新钩子状态
    if (hook.state === 'swinging') {
      hook.angle += hook.speed;
      if (hook.angle > Math.PI / 3 || hook.angle < -Math.PI / 3) {
        hook.speed = -hook.speed;
      }
    } else if (hook.state === 'extending') {
      hook.length += 8;
      const endX = hook.x + Math.cos(hook.angle) * hook.length;
      const endY = hook.y + Math.sin(hook.angle) * hook.length;

      // 检测碰撞
      for (const obj of gameRef.current.objects) {
        const dist = Math.sqrt((endX - obj.x) ** 2 + (endY - obj.y) ** 2);
        if (dist < obj.size * 0.5 + 8) {
          hook.hasObject = obj;
          hook.state = 'retracting';
          createParticles(obj.x, obj.y, obj.type === 'diamond' ? '#00ffff' : '#FFD700', 30);
          break;
        }
      }

      // 碰到底部或边界
      if (endY >= canvas.height - 10 || endX <= 0 || endX >= canvas.width) {
        hook.state = 'retracting';
      }
    } else if (hook.state === 'retracting') {
      const retractSpeed = hook.hasObject ? Math.max(1, 5 - hook.hasObject.weight * 0.05) : 8;
      hook.length -= retractSpeed;

      if (hook.length <= 50) {
        hook.length = 50;
        hook.state = 'swinging';

        if (hook.hasObject) {
          // 获得分数
          setScore(prev => {
            const newScore = prev + hook.hasObject!.value;
            if (newScore > highScore) {
              setHighScore(newScore);
            }
            return newScore;
          });

          // 显示消息
          if (hook.hasObject.value > 0) {
            message.success(`+${hook.hasObject.value} 分!`, 1);
          } else {
            message.error(`${hook.hasObject.value} 分!`, 1);
          }

          // 创建爆炸粒子
          createParticles(
            hook.x,
            hook.y,
            hook.hasObject.type === 'diamond' ? '#00ffff' : '#FFD700',
            50
          );

          // 移除物品
          const index = gameRef.current.objects.indexOf(hook.hasObject);
          if (index > -1) {
            gameRef.current.objects.splice(index, 1);
          }

          hook.hasObject = null;
        }
      }
    }

    // 绘制钩子携带的物品
    if (hook.hasObject) {
      const endX = hook.x + Math.cos(hook.angle) * hook.length;
      const endY = hook.y + Math.sin(hook.angle) * hook.length;
      hook.hasObject.x = endX;
      hook.hasObject.y = endY + 15;
    }

    gameRef.current.animationId = requestAnimationFrame(gameLoop);
  };

  // 处理点击
  const handleCanvasClick = () => {
    if (gameState !== 'playing') return;

    const hook = gameRef.current.hook;
    if (hook.state === 'swinging') {
      hook.state = 'extending';
    }
  };

  // 开始游戏
  const startGame = () => {
    setScore(0);
    setLevel(1);
    setTarget(500);
    setTimeLeft(60);
    setGameState('playing');

    gameRef.current.objects = generateObjects(1);
    gameRef.current.hook = {
      x: 400,
      y: 80,
      angle: 0,
      length: 50,
      speed: 0.03,
      state: 'swinging',
      hasObject: null,
    };
    gameRef.current.particles = [];

    if (gameRef.current.animationId) {
      cancelAnimationFrame(gameRef.current.animationId);
    }
    gameLoop();
  };

  // 下一关
  const nextLevel = () => {
    const newLevel = level + 1;
    setLevel(newLevel);
    setTarget(500 + (newLevel - 1) * 300);
    setTimeLeft(60);
    setGameState('playing');

    gameRef.current.objects = generateObjects(newLevel);
    gameRef.current.hook = {
      x: 400,
      y: 80,
      angle: 0,
      length: 50,
      speed: 0.03 + newLevel * 0.005,
      state: 'swinging',
      hasObject: null,
    };
  };

  // 计时器
  useEffect(() => {
    if (gameState !== 'playing') return;

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          // 检查是否过关
          if (score >= target) {
            setGameState('levelComplete');
            message.success('关卡完成！', 2);
          } else {
            setGameState('gameOver');
            message.error('游戏结束！', 2);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [gameState, score, target]);

  // 检查过关条件
  useEffect(() => {
    if (gameState === 'playing' && score >= target && timeLeft > 0) {
      setGameState('levelComplete');
      message.success('目标达成！准备下一关', 2);
    }
  }, [score, target, gameState, timeLeft]);

  // 清理
  useEffect(() => {
    return () => {
      if (gameRef.current.animationId) {
        cancelAnimationFrame(gameRef.current.animationId);
      }
    };
  }, []);

  return (
    <div className="cyberpunk-game-container">
      <div className="game-header">
        <Title level={2} className="game-title">
          <FireOutlined /> 赛博朋克·黄金矿工 <FireOutlined />
        </Title>
      </div>

      <div className="game-content">
        {/* 左侧信息面板 */}
        <Card className="info-panel cyberpunk-card">
          <Space direction="vertical" size="large" style={{ width: '100%' }}>
            <div className="stat-item">
              <Text className="stat-label">当前分数</Text>
              <div className="stat-value neon-text-cyan">{score}</div>
            </div>

            <div className="stat-item">
              <Text className="stat-label">目标分数</Text>
              <div className="stat-value neon-text-pink">{target}</div>
              <Progress
                percent={Math.min(100, (score / target) * 100)}
                strokeColor={{
                  '0%': '#00ffff',
                  '100%': '#ff00ff',
                }}
                trailColor="rgba(255, 255, 255, 0.1)"
                showInfo={false}
              />
            </div>

            <div className="stat-item">
              <Text className="stat-label">关卡</Text>
              <div className="stat-value neon-text-green">Level {level}</div>
            </div>

            <div className="stat-item">
              <Text className="stat-label">剩余时间</Text>
              <div className={`stat-value ${timeLeft <= 10 ? 'neon-text-red' : 'neon-text-yellow'}`}>
                {timeLeft}s
              </div>
              <Progress
                percent={(timeLeft / 60) * 100}
                strokeColor={timeLeft <= 10 ? '#ff0055' : '#ffff00'}
                trailColor="rgba(255, 255, 255, 0.1)"
                showInfo={false}
              />
            </div>

            <div className="stat-item">
              <Text className="stat-label"><TrophyOutlined /> 最高分</Text>
              <div className="stat-value neon-text-gold">{highScore}</div>
            </div>
          </Space>
        </Card>

        {/* 游戏画布 */}
        <div className="game-canvas-wrapper">
          <canvas
            ref={canvasRef}
            width={800}
            height={600}
            className="game-canvas"
            onClick={handleCanvasClick}
          />

          {/* 游戏状态覆盖层 */}
          {gameState === 'menu' && (
            <div className="game-overlay">
              <Card className="menu-card cyberpunk-card">
                <Title level={2} className="neon-text-cyan">赛博朋克·黄金矿工</Title>
                <Text className="game-description">
                  点击屏幕发射钩子，抓取宝藏！<br/>
                  <span className="neon-text-gold">金块</span>价值高，
                  <span className="neon-text-cyan">钻石</span>价值更高！<br/>
                  小心<span className="neon-text-gray">石头</span>很重会拖慢速度<br/>
                  <span className="neon-text-rainbow">神秘盒</span>可能是惊喜或惊吓！
                </Text>
                <Button
                  type="primary"
                  size="large"
                  onClick={startGame}
                  className="cyberpunk-button"
                >
                  开始游戏
                </Button>
              </Card>
            </div>
          )}

          {gameState === 'levelComplete' && (
            <div className="game-overlay">
              <Card className="menu-card cyberpunk-card">
                <Title level={2} className="neon-text-green">关卡完成！</Title>
                <Text className="game-description">
                  得分: <span className="neon-text-cyan">{score}</span><br/>
                  目标: <span className="neon-text-pink">{target}</span>
                </Text>
                <Button
                  type="primary"
                  size="large"
                  onClick={nextLevel}
                  className="cyberpunk-button"
                >
                  下一关
                </Button>
              </Card>
            </div>
          )}

          {gameState === 'gameOver' && (
            <div className="game-overlay">
              <Card className="menu-card cyberpunk-card">
                <Title level={2} className="neon-text-red">游戏结束</Title>
                <Text className="game-description">
                  最终得分: <span className="neon-text-cyan">{score}</span><br/>
                  目标分数: <span className="neon-text-pink">{target}</span><br/>
                  最高分: <span className="neon-text-gold">{highScore}</span>
                </Text>
                <Button
                  type="primary"
                  size="large"
                  onClick={startGame}
                  className="cyberpunk-button"
                >
                  重新开始
                </Button>
              </Card>
            </div>
          )}
        </div>

        {/* 右侧说明面板 */}
        <Card className="guide-panel cyberpunk-card">
          <Title level={4} className="neon-text-cyan">游戏说明</Title>
          <Space direction="vertical" size="small" style={{ width: '100%' }}>
            <div className="guide-item">
              <div className="guide-icon neon-text-gold">💰</div>
              <div>
                <div className="guide-title">金块</div>
                <div className="guide-desc">价值中等，重量适中</div>
              </div>
            </div>

            <div className="guide-item">
              <div className="guide-icon neon-text-cyan">💎</div>
              <div>
                <div className="guide-title">钻石</div>
                <div className="guide-desc">价值极高，重量轻</div>
              </div>
            </div>

            <div className="guide-item">
              <div className="guide-icon neon-text-gray">🪨</div>
              <div>
                <div className="guide-title">石头</div>
                <div className="guide-desc">价值低，重量大</div>
              </div>
            </div>

            <div className="guide-item">
              <div className="guide-icon neon-text-rainbow">❓</div>
              <div>
                <div className="guide-title">神秘盒</div>
                <div className="guide-desc">随机加分或扣分</div>
              </div>
            </div>

            <div className="guide-tips">
              <Title level={5} className="neon-text-pink">技巧</Title>
              <ul>
                <li>优先抓取钻石获得高分</li>
                <li>避免抓取石头浪费时间</li>
                <li>把握好钩子摆动的时机</li>
                <li>神秘盒有风险，谨慎抓取</li>
              </ul>
            </div>
          </Space>
        </Card>
      </div>
    </div>
  );
};

export default CyberpunkGoldMiner;
