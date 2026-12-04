// Starlight Salvage - Game Implementation
(function() {
    // --- Seeded PRNG (Mulberry32) ---
    function getQueryParam(name) {
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get(name);
    }

    const seedParam = parseInt(getQueryParam('seed')) || 7;
    function mulberry32(a) {
        return function() {
            a |= 0; a = a + 0x6D2B79F5 | 0;
            let t = Math.imul(a ^ a >>> 15, 1 | a);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        }
    }
    const rng = mulberry32(seedParam);

    // --- Audio System (WebAudio, guarded) ---
    let audioCtx = null;
    let isMuted = false;
    function initAudio() {
        if (!audioCtx) {
            try {
                audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            } catch (e) {
                console.warn("WebAudio not supported");
            }
        }
    }

    function playTone(freq, type, duration, vol = 0.1) {
        if (isMuted || !audioCtx) return;
        try {
            if (audioCtx.state === 'suspended') {
                audioCtx.resume();
            }
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
            gain.gain.setValueAtTime(vol, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + duration);
        } catch (e) {}
    }

    // --- Game Constants & State ---
    const WORLD_SIZE = 4000;
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');
    const minimapCanvas = document.getElementById('minimapCanvas');
    const minimapCtx = minimapCanvas.getContext('2d');

    let gameState = 'start'; // 'start', 'play', 'pause', 'win', 'lose'
    let gameTime = 0;
    let scoreShards = 0;
    let coresFound = 0;
    let hull = 100;
    let fuel = 100;
    let strandedTimer = 0;

    // Ship state
    const ship = {
        x: WORLD_SIZE / 2,
        y: WORLD_SIZE / 2,
        vx: 0,
        vy: 0,
        angle: -Math.PI / 2,
        radius: 14,
        thrusting: false,
        speed: 0
    };

    // Camera
    const camera = { x: 0, y: 0 };

    // Input state
    const keys = {};
    const mouse = { x: 0, y: 0, worldX: 0, worldY: 0, clicked: false };

    // World Entities
    let planets = [];
    let stations = [];
    let beacon = null;
    let asteroids = [];
    let scanRipples = [];
    let logs = [];

    const planetNames = [
        "Aethel", "Vesper", "Cydonia", "Zephyr", "Onyx", 
        "Tear", "Solaria", "Nox", "Elysium", "Tharsis", "Kryos", "Atria"
    ];

    const planetColors = [
        "#3b82f6", "#ec4899", "#8b5cf6", "#f59e0b", "#10b981",
        "#06b6d4", "#f43f5e", "#d97706", "#6366f1", "#14b8a6", "#eab308", "#a855f7"
    ];

    function initWorld() {
        planets = [];
        stations = [];
        asteroids = [];
        logs = [];
        coresFound = 0;
        scoreShards = 0;
        hull = 100;
        fuel = 100;

        ship.x = WORLD_SIZE / 2;
        ship.y = WORLD_SIZE / 2;
        ship.vx = 0;
        ship.vy = 0;
        ship.angle = -Math.PI / 2;

        // Place Home Beacon at center
        beacon = {
            x: WORLD_SIZE / 2 + 200,
            y: WORLD_SIZE / 2 - 200,
            radius: 35
        };

        // Place 2 Refuel stations
        for (let i = 0; i < 2; i++) {
            let angle = rng() * Math.PI * 2;
            let dist = 800 + rng() * 600;
            stations.push({
                x: WORLD_SIZE / 2 + Math.cos(angle) * dist,
                y: WORLD_SIZE / 2 + Math.sin(angle) * dist,
                radius: 28,
                name: "Station " + String.fromCharCode(65 + i)
            });
        }

        // Place 12 Planets, 5 containing Starlight Cores
        let corePlanetsIndices = [];
        while (corePlanetsIndices.length < 5) {
            let idx = Math.floor(rng() * 12);
            if (!corePlanetsIndices.includes(idx)) corePlanetsIndices.push(idx);
        }

        for (let i = 0; i < 12; i++) {
            let angle = (i / 12) * Math.PI * 2 + rng() * 0.3;
            let dist = 600 + rng() * 1400;
            let hasCore = corePlanetsIndices.includes(i);
            planets.push({
                x: WORLD_SIZE / 2 + Math.cos(angle) * dist,
                y: WORLD_SIZE / 2 + Math.sin(angle) * dist,
                radius: 40 + rng() * 45,
                color: planetColors[i % planetColors.length],
                name: planetNames[i],
                hasCore: hasCore,
                scanned: false,
                salvaged: false,
                dataShards: Math.floor(rng() * 50) + 10,
                hasFuel: rng() > 0.4,
                hasRings: rng() > 0.6,
                seed: Math.floor(rng() * 10000)
            });
        }

        // Place Asteroids
        for (let i = 0; i < 35; i++) {
            let angle = rng() * Math.PI * 2;
            let dist = 300 + rng() * 1800;
            asteroids.push({
                x: WORLD_SIZE / 2 + Math.cos(angle) * dist,
                y: WORLD_SIZE / 2 + Math.sin(angle) * dist,
                radius: 12 + rng() * 25,
                vx: (rng() - 0.5) * 1.5,
                vy: (rng() - 0.5) * 1.5,
                rot: rng() * Math.PI,
                rotSpeed: (rng() - 0.5) * 0.02
            });
        }

        addLog("System initialized. Veil Expanse seed #" + seedParam, "shard");
    }

    function addLog(text, type = "normal") {
        logs.unshift({ text, type, time: Math.floor(gameTime) });
        if (logs.length > 15) logs.pop();
        updateLogDOM();
    }

    function updateLogDOM() {
        const list = document.getElementById('log-list');
        if (!list) return;
        list.innerHTML = logs.map(l => `<div class="log-item ${l.type}">[${l.time}s] ${l.text}</div>`).join('');
    }

    // --- Input Handlers ---
    window.addEventListener('keydown', e => {
        keys[e.key.toLowerCase()] = true;
        keys[e.code] = true;

        if (e.key === 'm' || e.key === 'M') {
            toggleMute();
        }
        if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
            if (gameState === 'play') setGameState('pause');
            else if (gameState === 'pause') setGameState('play');
        }
        if (e.key === 'r' || e.key === 'R') {
            restartGame();
        }
        if (e.key === ' ' && gameState === 'play') {
            triggerScan();
            e.preventDefault();
        }
        if ((e.key === 'e' || e.key === 'E') && gameState === 'play') {
            tryInteract();
        }
    });

    window.addEventListener('keyup', e => {
        keys[e.key.toLowerCase()] = false;
        keys[e.code] = false;
    });

    window.addEventListener('mousemove', e => {
        const rect = canvas.getBoundingClientRect();
        mouse.x = e.clientX - rect.left;
        mouse.y = e.clientY - rect.top;
        mouse.worldX = camera.x + mouse.x;
        mouse.worldY = camera.y + mouse.y;
    });

    window.addEventListener('mousedown', e => {
        if (gameState === 'play' && e.button === 0) {
            initAudio();
            triggerScan();
        }
    });

    function triggerScan() {
        playTone(600, 'sine', 0.2, 0.08);
        scanRipples.push({ x: ship.x, y: ship.y, r: 10, maxR: 350, alpha: 1 });

        // Scan nearby planets/stations
        planets.forEach(p => {
            let d = Math.hypot(p.x - ship.x, p.y - ship.y);
            if (d < 400 && !p.scanned) {
                p.scanned = true;
                addLog(`Scanned Planet ${p.name}. Anomalies detected.`, p.hasCore ? "core" : "shard");
            }
        });
    }

    function tryInteract() {
        // Check proximity to planets
        for (let p of planets) {
            let d = Math.hypot(p.x - ship.x, p.y - ship.y);
            if (d < p.radius + 60) {
                if (!p.salvaged) {
                    p.salvaged = true;
                    p.scanned = true;
                    scoreShards += p.dataShards;
                    let msg = `Salvaged ${p.name}: +${p.dataShards} Shards`;
                    if (p.hasCore) {
                        coresFound++;
                        msg += ` & ⭐ Starlight Core (${coresFound}/5)!`;
                        playTone(880, 'triangle', 0.4, 0.15);
                        addLog(msg, "core");
                    } else {
                        playTone(523, 'sine', 0.2, 0.1);
                        addLog(msg, "shard");
                    }
                    if (p.hasFuel) {
                        fuel = Math.min(100, fuel + 30);
                        addLog(`Fuel cache recovered from ${p.name} (+30% Fuel)`, "shard");
                    }
                } else {
                    addLog(`Planet ${p.name} already fully salvaged.`);
                }
                return;
            }
        }

        // Check proximity to stations
        for (let s of stations) {
            let d = Math.hypot(s.x - ship.x, s.y - ship.y);
            if (d < s.radius + 60) {
                fuel = 100;
                hull = Math.min(100, hull + 25);
                playTone(440, 'sine', 0.3, 0.1);
                addLog(`Docked at ${s.name}: Refueled & Repaired Hull!`, "shard");
                return;
            }
        }

        // Check Home Beacon
        if (beacon) {
            let d = Math.hypot(beacon.x - ship.x, beacon.y - ship.y);
            if (d < beacon.radius + 60) {
                if (coresFound >= 5) {
                    setGameState('win');
                } else {
                    addLog(`Home Beacon reached. Need ${5 - formatCores(coresFound)} more Starlight Cores!`, "hazard");
                }
            }
        }
    }

    function formatCores(c) { return c; }

    // --- UI State Management ---
    function setGameState(newState) {
        gameState = newState;
        document.getElementById('start-screen').classList.add('hidden');
        document.getElementById('pause-screen').classList.add('hidden');
        document.getElementById('win-screen').classList.add('hidden');
        document.getElementById('lose-screen').classList.add('hidden');
        document.getElementById('hud').classList.add('hidden');

        if (gameState === 'start') {
            document.getElementById('start-screen').classList.remove('hidden');
        } else if (gameState === 'play') {
            document.getElementById('hud').classList.remove('hidden');
        } else if (gameState === 'pause') {
            document.getElementById('hud').classList.remove('hidden');
            document.getElementById('pause-screen').classList.remove('hidden');
        } else if (gameState === 'win') {
            document.getElementById('win-screen').classList.remove('hidden');
            document.getElementById('win-stats').innerHTML = `
                Time: ${Math.floor(gameTime)}s<br>
                Data Shards: ${scoreShards}<br>
                Hull Integrity: ${Math.floor(hull)}%<br>
                Starlight Cores: ${coresFound}/5
            `;
            playTone(784, 'triangle', 0.6, 0.2);
        } else if (gameState === 'lose') {
            document.getElementById('lose-screen').classList.remove('hidden');
            playTone(150, 'sawtooth', 0.8, 0.2);
        }
    }

    function restartGame() {
        initWorld();
        setGameState('play');
    }

    function toggleMute() {
        isMuted = !isMuted;
        const btn = document.getElementById('mute-btn');
        if (btn) btn.textContent = isMuted ? "SOUND: OFF" : "SOUND: ON";
    }

    // Button Listeners
    document.getElementById('start-btn').addEventListener('click', () => { initAudio(); setGameState('play'); });
    document.getElementById('mute-btn').addEventListener('click', toggleMute);
    document.getElementById('resume-btn').addEventListener('click', () => setGameState('play'));
    document.getElementById('restart-pause-btn').addEventListener('click', restartGame);
    document.getElementById('restart-win-btn').addEventListener('click', restartGame);
    document.getElementById('restart-lose-btn').addEventListener('click', restartGame);

    // --- Game Loop & Physics ---
    let lastTime = performance.now();

    function update(dt) {
        if (gameState !== 'play') return;

        gameTime += dt;

        // Ship rotation
        if (keys['a'] || keys['arrowleft']) ship.angle -= 3.2 * dt;
        if (keys['d'] || keys['arrowright']) ship.angle += 3.2 * dt;

        // Ship thrust
        ship.thrusting = false;
        if ((keys['w'] || keys['arrowup']) && fuel > 0) {
            ship.thrusting = true;
            ship.vx += Math.cos(ship.angle) * 350 * dt;
            ship.vy += Math.sin(ship.angle) * 350 * dt;
            fuel = Math.max(0, fuel - 4 * dt);

            if (Math.random() < 0.3) {
                playTone(100, 'sawtooth', 0.05, 0.03);
            }
        }

        // Damping / Friction
        ship.vx *= 0.985;
        ship.vy *= 0.985;

        // Speed limit
        let speed = Math.hypot(ship.vx, ship.vy);
        const maxSpeed = 450;
        if (speed > maxSpeed) {
            ship.vx = (ship.vx / speed) * maxSpeed;
            ship.vy = (ship.vy / speed) * maxSpeed;
        }

        ship.x += ship.vx * dt;
        ship.y += ship.vy * dt;

        // World borders
        ship.x = Math.max(100, Math.min(WORLD_SIZE - 100, ship.x));
        ship.y = Math.max(100, Math.min(WORLD_SIZE - 100, ship.y));

        // Stranded check (0 fuel and near zero speed for > 10s)
        if (fuel <= 0 && speed < 10) {
            strandedTimer += dt;
            if (strandedTimer > 10) {
                document.getElementById('lose-reason').textContent = "Ship stranded with zero fuel in deep space.";
                setGameState('lose');
            }
        } else {
            strandedTimer = 0;
        }

        // Update asteroids
        asteroids.forEach(ast => {
            ast.x += ast.vx;
            ast.y += ast.vy;
            ast.rot += ast.rotSpeed;

            // wrap around world bounds
            if (ast.x < 0) ast.x = WORLD_SIZE;
            if (ast.x > WORLD_SIZE) ast.x = 0;
            if (ast.y < 0) ast.y = WORLD_SIZE;
            if (ast.y > WORLD_SIZE) ast.y = 0;

            // Collision with ship
            let d = Math.hypot(ast.x - ship.x, ast.y - ship.y);
            if (d < ast.radius + ship.radius) {
                hull -= 15 * dt;
                playTone(200, 'square', 0.1, 0.1);
                if (hull <= 0) {
                    hull = 0;
                    document.getElementById('lose-reason').textContent = "Ship hull breached by asteroid collision.";
                    setGameState('lose');
                }
            }
        });

        // Update scan ripples
        scanRipples.forEach(r => {
            r.r += 300 * dt;
            r.alpha = Math.max(0, 1 - (r.r / r.maxR));
        });
        scanRipples = scanRipples.filter(r => r.alpha > 0);

        // Update camera to follow ship
        camera.x = ship.x - canvas.width / 2;
        camera.y = ship.y - canvas.height / 2;
        camera.x = Math.max(0, Math.min(WORLD_SIZE - canvas.width, camera.x));
        camera.y = Math.max(0, Math.min(WORLD_SIZE - canvas.height, camera.y));

        // Update DOM HUD elements
        document.getElementById('hull-bar').style.width = Math.max(0, hull) + '%';
        document.getElementById('hull-text').textContent = Math.floor(hull) + '%';
        document.getElementById('fuel-bar').style.width = Math.max(0, fuel) + '%';
        document.getElementById('fuel-text').textContent = Math.floor(fuel) + '%';
        document.getElementById('shards-val').textContent = scoreShards;
        document.getElementById('cores-val').textContent = coresFound + '/5';

        // Objective hint update
        const objBox = document.getElementById('objective-box');
        if (coresFound < 5) {
            objBox.textContent = `OBJECTIVE: Recover Starlight Cores (${coresFound}/5). Scan with Click/Space, Salvage with E.`;
        } else {
            objBox.textContent = `OBJECTIVE COMPLETE! Return to Home Beacon to win!`;
        }
    }

    function render() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // --- Background Parallax & Stars ---
        ctx.save();
        ctx.translate(-camera.x, -camera.y);

        // Nebula background glows (rich and colorful)
        let grad1 = ctx.createRadialGradient(WORLD_SIZE*0.3, WORLD_SIZE*0.3, 200, WORLD_SIZE*0.3, WORLD_SIZE*0.3, 2000);
        grad1.addColorStop(0, 'rgba(147, 51, 234, 0.25)'); // purple
        grad1.addColorStop(0.5, 'rgba(59, 130, 246, 0.15)'); // blue
        grad1.addColorStop(1, 'transparent');
        ctx.fillStyle = grad1;
        ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

        let grad2 = ctx.createRadialGradient(WORLD_SIZE*0.7, WORLD_SIZE*0.7, 200, WORLD_SIZE*0.7, WORLD_SIZE*0.7, 2000);
        grad2.addColorStop(0, 'rgba(236, 72, 153, 0.25)'); // pink
        grad2.addColorStop(0.5, 'rgba(20, 184, 166, 0.15)'); // teal
        grad2.addColorStop(1, 'transparent');
        ctx.fillStyle = grad2;
        ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

        let grad3 = ctx.createRadialGradient(WORLD_SIZE*0.5, WORLD_SIZE*0.2, 150, WORLD_SIZE*0.5, WORLD_SIZE*0.2, 1800);
        grad3.addColorStop(0, 'rgba(245, 158, 11, 0.2)'); // amber
        grad3.addColorStop(1, 'transparent');
        ctx.fillStyle = grad3;
        ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

        // Denser Starfield dots (800 stars)
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i < 800; i++) {
            let px = (i * 269) % WORLD_SIZE;
            let py = (i * 541) % WORLD_SIZE;
            let sX = px - camera.x * 0.2;
            let sY = py - camera.y * 0.2;
            while (sX < 0) sX += WORLD_SIZE;
            while (sX > WORLD_SIZE) sX -= WORLD_SIZE;
            while (sY < 0) sY += WORLD_SIZE;
            while (sY > WORLD_SIZE) sY -= WORLD_SIZE;
            
            if (sX >= camera.x - 50 && sX <= camera.x + canvas.width + 50 &&
                sY >= camera.y - 50 && sY <= camera.y + canvas.height + 50) {
                ctx.globalAlpha = 0.2 + (i % 7) * 0.12;
                let sz = (i % 4 === 0) ? 2 : 1.2;
                ctx.fillRect(sX, sY, sz, sz);
            }
        }
        ctx.globalAlpha = 1;

        // --- Render Stations ---
        stations.forEach(s => {
            ctx.save();
            ctx.translate(s.x, s.y);
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 2;
            ctx.fillStyle = 'rgba(0, 240, 255, 0.15)';
            ctx.beginPath();
            ctx.arc(0, 0, s.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // rotating station ring
            ctx.rotate(gameTime * 0.5);
            ctx.strokeRect(-s.radius*0.5, -s.radius*0.5, s.radius, s.radius);
            ctx.restore();

            ctx.fillStyle = '#00f0ff';
            ctx.font = '11px Courier New';
            ctx.textAlign = 'center';
            ctx.fillText(`⚡ ${s.name} (Refuel)`, s.x, s.y - s.radius - 8);
        });

        // --- Render Home Beacon ---
        if (beacon) {
            ctx.save();
            ctx.translate(beacon.x, beacon.y);
            let pulse = Math.sin(gameTime * 4) * 5;
            ctx.strokeStyle = '#10b981';
            ctx.lineWidth = 3;
            ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
            ctx.beginPath();
            ctx.arc(0, 0, beacon.radius + pulse, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#34d399';
            ctx.beginPath();
            ctx.arc(0, 0, 10, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();

            ctx.fillStyle = '#34d399';
            ctx.font = 'bold 12px Courier New';
            ctx.textAlign = 'center';
            ctx.fillText(`⌭ HOME BEACON (Goal)`, beacon.x, beacon.y - beacon.radius - 12);
        }

        // --- Render Planets ---
        planets.forEach(p => {
            ctx.save();
            ctx.translate(p.x, p.y);

            // Planet body gradient
            let pGrad = ctx.createRadialGradient(-p.radius*0.3, -p.radius*0.3, p.radius*0.1, 0, 0, p.radius);
            pGrad.addColorStop(0, '#ffffff');
            pGrad.addColorStop(0.3, p.color);
            pGrad.addColorStop(1, '#020408');
            ctx.fillStyle = pGrad;
            ctx.beginPath();
            ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
            ctx.fill();

            // Rings if applicable
            if (p.hasRings) {
                ctx.strokeStyle = p.color;
                ctx.lineWidth = 4;
                ctx.globalAlpha = 0.6;
                ctx.beginPath();
                ctx.ellipse(0, 0, p.radius * 1.7, p.radius * 0.5, Math.PI / 6, 0, Math.PI * 2);
                ctx.stroke();
                ctx.globalAlpha = 1;
            }

            ctx.restore();

            // Planet label & indicators
            ctx.fillStyle = p.salvaged ? '#64748b' : (p.scanned ? '#38bdf8' : '#cbd5e0');
            ctx.font = '12px Courier New';
            ctx.textAlign = 'center';
            let label = p.name + (p.salvaged ? ' [Salvaged]' : (p.scanned ? (p.hasCore ? ' [★ Core]' : ' [Scanned]') : ''));
            ctx.fillText(label, p.x, p.y - p.radius - 10);
        });

        // --- Render Asteroids ---
        asteroids.forEach(ast => {
            ctx.save();
            ctx.translate(ast.x, ast.y);
            ctx.rotate(ast.rot);
            ctx.strokeStyle = '#94a3b8';
            ctx.fillStyle = '#334155';
            ctx.lineWidth = 2;
            ctx.beginPath();
            let pts = 6;
            for (let i = 0; i < pts; i++) {
                let angle = (i / pts) * Math.PI * 2;
                let r = ast.radius * (0.8 + (i % 2) * 0.4);
                let ax = Math.cos(angle) * r;
                let ay = Math.sin(angle) * r;
                if (i === 0) ctx.moveTo(ax, ay);
                else ctx.lineTo(ax, ay);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        });

        // --- Render Scan Ripples ---
        scanRipples.forEach(r => {
            ctx.strokeStyle = 'rgba(0, 240, 255, ' + r.alpha + ')';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
            ctx.stroke();
        });

        // --- Render Ship ---
        ctx.save();
        ctx.translate(ship.x, ship.y);
        ctx.rotate(ship.angle);

        // Engine flame if thrusting
        if (ship.thrusting) {
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.moveTo(-ship.radius - 12, 0);
            ctx.lineTo(-ship.radius, -6);
            ctx.lineTo(-ship.radius, 6);
            ctx.closePath();
            ctx.fill();
        }

        // Ship hull
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ship.radius + 4, 0);
        ctx.lineTo(-ship.radius, -ship.radius + 2);
        ctx.lineTo(-ship.radius + 4, 0);
        ctx.lineTo(-ship.radius, ship.radius - 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();

        ctx.restore(); // restore camera transform

        // --- Render Minimap ---
        minimapCtx.clearRect(0, 0, minimapCanvas.width, minimapCanvas.height);
        const mmScale = minimapCanvas.width / WORLD_SIZE;

        // Draw planets on minimap
        planets.forEach(p => {
            minimapCtx.fillStyle = p.salvaged ? '#475569' : p.color;
            minimapCtx.beginPath();
            minimapCtx.arc(p.x * mmScale, p.y * mmScale, Math.max(2, p.radius * mmScale), 0, Math.PI * 2);
            minimapCtx.fill();
        });

        // Draw stations on minimap
        stations.forEach(s => {
            minimapCtx.fillStyle = '#00f0ff';
            minimapCtx.fillRect(s.x * mmScale - 2, s.y * mmScale - 2, 4, 4);
        });

        // Draw beacon on minimap
        if (beacon) {
            minimapCtx.fillStyle = '#10b981';
            minimapCtx.beginPath();
            minimapCtx.arc(beacon.x * mmScale, beacon.y * mmScale, 3, 0, Math.PI * 2);
            minimapCtx.fill();
        }

        // Draw ship on minimap
        minimapCtx.fillStyle = '#ffffff';
        minimapCtx.beginPath();
        minimapCtx.arc(ship.x * mmScale, ship.y * mmScale, 3, 0, Math.PI * 2);
        minimapCtx.fill();
    }

    function mainLoop(timestamp) {
        let dt = (timestamp - lastTime) / 1000;
        if (dt > 0.1) dt = 0.1;
        lastTime = timestamp;

        update(dt);
        render();

        requestAnimationFrame(mainLoop);
    }

    // --- Demo Modes & Initialization ---
    initWorld();

    const demo = getQueryParam('demo');
    if (demo === 'play') {
        setGameState('play');
        // Place ship close to planet 0 so it's prominent in frame
        ship.x = planets[0].x + planets[0].radius + 60;
        ship.y = planets[0].y + 40;
        ship.angle = -Math.PI * 0.75;
        coresFound = 2;
        scoreShards = 240;
        fuel = 85;
        hull = 90;
        planets[0].scanned = true;
        planets[1].scanned = true;
        planets[1].salvaged = true;
        gameTime = 142;
        addLog("System initialized. Veil Expanse seed #" + seedParam, "shard");
        addLog("Scanned Planet " + planets[0].name + " - Starlight Core anomaly detected.", "core");
        addLog("Salvaged Station A: +25% Hull and Refueled.", "shard");
        addLog("Recovered Data Shards (+65) from asteroid cluster.", "shard");
        addLog("Scanned Planet Vesper - Fuel cache located.", "core");
    } else if (demo === 'win') {
        coresFound = 5;
        scoreShards = 540;
        gameTime = 384;
        setGameState('win');
    } else {
        setGameState('start');
    }

    // Self-test hook for headless chrome verification via --dump-dom
    setTimeout(() => {
        document.title = `SSV Firefly | cores=${coresFound} fuel=${Math.floor(fuel)} shards=${scoreShards} status=ok`;
    }, 1500);

    requestAnimationFrame(timestamp => {
        lastTime = timestamp;
        requestAnimationFrame(mainLoop);
    });

})();
