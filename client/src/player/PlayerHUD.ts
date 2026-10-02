import { PlayerStats } from './PlayerStats';

export class PlayerHUD {
    private stats: PlayerStats;
    private container: HTMLElement;
    private vignetteElement: HTMLElement;
    private objective: HTMLElement;
    private feedback: HTMLElement;
    private feedbackTimer?: number;
    private initialized = false;
    private crosshair: HTMLElement;
    private stanceIndicator: HTMLElement;
    private techniqueIndicator: HTMLElement;
    private woundIndicators: HTMLElement[];
    private drawnIndicator: HTMLElement;

    constructor(stats: PlayerStats) {
        this.stats = stats;
        this.container = document.createElement('div');
        this.container.id = 'player-hud';
        this.container.setAttribute('aria-label', 'Player status');

        const style = document.createElement('style');
        style.textContent = `
            #player-hud {
                position: fixed; inset: 0; z-index: 30; overflow: hidden;
                pointer-events: none; user-select: none; color: #e8dcc8;
                font: 12px/1.5 Georgia, 'Times New Roman', serif;
                --hud-edge: clamp(16px, 3vw, 40px);
            }
            #player-hud *, #player-hud *::before, #player-hud *::after {
                box-sizing: border-box; pointer-events: none;
            }
            #player-hud .hud-vignette {
                position: absolute; inset: 0; opacity: 0;
                background: radial-gradient(ellipse at center, transparent 40%, rgba(60, 20, 15, .85) 100%);
                transition: opacity 300ms ease;
                pointer-events: none;
            }
            #player-hud .hud-diegetic {
                position: absolute;
                bottom: max(var(--hud-edge), env(safe-area-inset-bottom));
                left: max(var(--hud-edge), env(safe-area-inset-left));
                display: flex; flex-direction: column; gap: 12px;
                align-items: flex-start;
            }
            #player-hud .hud-diegetic-item {
                display: flex; align-items: center; gap: 8px;
                background: linear-gradient(135deg, rgba(30, 25, 20, .85), rgba(20, 18, 15, .95));
                border: 1px solid rgba(120, 90, 60, .4);
                border-radius: 2px;
                padding: 6px 10px;
                box-shadow: 0 2px 12px rgba(0,0,0,.4), inset 0 0 0 1px rgba(255,240,220,.05);
                min-width: 160px;
                transition: transform 150ms ease, opacity 150ms ease;
            }
            #player-hud .hud-diegetic-item.hidden { opacity: 0; transform: translateX(-20px); pointer-events: none; }
            #player-hud .hud-icon { font-size: 14px; line-height: 1; color: #c8b890; }
            #player-hud .hud-bar { height: 4px; width: 100px; background: rgba(60,50,35,.5); border-radius: 1px; overflow: hidden; position: relative; }
            #player-hud .hud-bar-fill { height: 100%; background: linear-gradient(90deg, #a88040, #d4b860); transform-origin: left; transition: transform 200ms ease-out; }
            #player-hud .hud-label { font: 10px/1.2 system-ui, sans-serif; text-transform: uppercase; letter-spacing: .12em; color: #9a8870; margin-bottom: 2px; }
            #player-hud .hud-value { font: 11px/1.2 Georgia, serif; font-variant-numeric: tabular-nums; color: #e8dcc8; }
            #player-hud .hud-crosshair {
                position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%);
                width: 26px; height: 26px; pointer-events: none;
                display: flex; align-items: center; justify-content: center;
                transition: transform 120ms ease, opacity 150ms ease;
            }
            #player-hud .hud-crosshair::before {
                content: ''; position: absolute;
                width: 4px; height: 4px; border-radius: 50%;
                background: rgba(245, 235, 210, 0.85);
                box-shadow: 0 0 4px rgba(255, 210, 120, 0.7);
                transition: transform 120ms ease, background-color 120ms ease;
            }
            #player-hud .hud-crosshair::after {
                content: ''; position: absolute;
                width: 18px; height: 18px; border-radius: 50%;
                border: 1px solid rgba(220, 200, 160, 0.35);
                box-shadow: 0 0 6px rgba(0, 0, 0, 0.5);
                transition: transform 120ms ease, border-color 120ms ease, box-shadow 120ms ease;
            }
            #player-hud .hud-crosshair.attacking::before {
                background: rgba(255, 120, 60, 0.95);
                transform: scale(1.4);
            }
            #player-hud .hud-crosshair.attacking::after {
                transform: scale(1.65);
                border-color: rgba(255, 110, 50, 0.85);
                box-shadow: 0 0 12px rgba(255, 80, 20, 0.55);
            }
            #player-hud .hud-crosshair.parrying::before {
                background: rgba(120, 240, 140, 0.95);
                transform: scale(1.2);
            }
            #player-hud .hud-crosshair.parrying::after {
                transform: scale(1.3) rotate(45deg);
                border-color: rgba(120, 240, 140, 0.9);
                box-shadow: 0 0 12px rgba(100, 240, 120, 0.6);
            }
            #player-hud .hud-crosshair.blocking::after {
                transform: scale(0.85);
                border-color: rgba(100, 175, 255, 0.85);
                box-shadow: 0 0 10px rgba(80, 150, 255, 0.5);
            }
            #player-hud .hud-objective {
                position: absolute; top: max(var(--hud-edge), env(safe-area-inset-top));
                left: max(var(--hud-edge), env(safe-area-inset-left));
                right: max(var(--hud-edge), env(safe-area-inset-right));
                width: fit-content; max-width: min(480px, 50vw); margin: 0 auto;
                padding: 10px 16px; text-align: center;
                background: linear-gradient(135deg, rgba(25,22,18,.92), rgba(18,16,14,.95));
                border: 1px solid rgba(100,80,50,.35); border-radius: 2px;
                box-shadow: 0 4px 24px rgba(0,0,0,.5), inset 0 0 0 1px rgba(255,240,220,.06);
                font: 13px/1.6 Georgia, serif; color: #e0d0b8;
                opacity: 0; transform: translateY(-10px);
                transition: opacity 300ms ease, transform 300ms ease;
            }
            #player-hud .hud-objective.visible { opacity: 1; transform: translateY(0); }
            #player-hud .hud-feedback {
                position: absolute; top: 58%; left: 50%; transform: translate(-50%, 8px);
                width: max-content; max-width: min(520px, calc(100% - 48px)); padding: 10px 20px;
                text-align: center; overflow-wrap: anywhere; border-left: 3px solid #8a7040;
                opacity: 0; transition: opacity 200ms ease, transform 200ms ease;
                background: linear-gradient(135deg, rgba(30,26,22,.95), rgba(20,18,15,.98));
                border: 1px solid rgba(100,80,50,.3); border-radius: 2px;
                padding: 10px 20px; font: 13px/1.5 Georgia, serif;
            }
            #player-hud .hud-feedback[data-visible='true'] { opacity: 1; transform: translate(-50%, 0); }
            #player-hud .hud-feedback[data-kind='damage'],
            #player-hud .hud-feedback[data-kind='hurt'],
            #player-hud .hud-feedback[data-kind='error'] { border-left-color: #a84030; color: #e8a090; }
            #player-hud .hud-feedback[data-kind='parry'],
            #player-hud .hud-feedback[data-kind='success'],
            #player-hud .hud-feedback[data-kind='forge'] { border-left-color: #608050; color: #c0e0b0; }
            #player-hud .hud-feedback[data-kind='clash'] { border-left-color: #c0a050; color: #f0e0a0; }
            #player-hud .hud-controls {
                position: absolute; bottom: max(var(--hud-edge), env(safe-area-inset-bottom));
                right: max(var(--hud-edge), env(safe-area-inset-right));
                width: fit-content; max-width: 900px; padding: 8px 12px;
                display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 4px 10px;
                font: 10px/1.4 system-ui, sans-serif; color: #8a7860;
            }
            #player-hud .hud-hint { white-space: nowrap; display: flex; align-items: center; gap: 4px; }
            #player-hud kbd { font: inherit; font-weight: 600; margin-right: 4px; color: #b8a080; background: rgba(30,25,20,.6); padding: 1px 5px; border-radius: 2px; border: 1px solid rgba(100,80,50,.3); }
            @media (max-width: 600px) {
                #player-hud .hud-diegetic { left: 50%; transform: translateX(-50%); bottom: 12px; flex-direction: row; flex-wrap: wrap; justify-content: center; }
                #player-hud .hud-diegetic-item { min-width: auto; padding: 4px 8px; }
                #player-hud .hud-bar { width: 60px; }
                #player-hud .hud-objective { width: 90vw; font-size: 12px; padding: 8px 12px; }
                #player-hud .hud-controls { left: 50%; transform: translateX(-50%); right: auto; justify-content: center; padding: 6px 10px; font-size: 9px; }
            }
            @media (max-height: 450px) {
                #player-hud .hud-diegetic { gap: 6px; }
                #player-hud .hud-objective { top: 8px; font-size: 11px; padding: 6px 10px; }
            }
            @media (prefers-reduced-motion: reduce) {
                #player-hud .hud-diegetic-item, #player-hud .hud-bar-fill, #player-hud .hud-crosshair,
                #player-hud .hud-objective, #player-hud .hud-feedback { transition: none; }
            }
        `;

        this.vignetteElement = document.createElement('div');
        this.vignetteElement.className = 'hud-vignette';
        this.vignetteElement.setAttribute('aria-hidden', 'true');

        this.crosshair = document.createElement('div');
        this.crosshair.className = 'hud-crosshair';
        this.crosshair.setAttribute('aria-hidden', 'true');

        const diegetic = document.createElement('div');
        diegetic.className = 'hud-diegetic';

        this.stanceIndicator = this.createStanceIndicator();
        this.techniqueIndicator = this.createTechniqueIndicator();
        this.woundIndicators = this.createWoundIndicators();
        this.drawnIndicator = this.createDrawnIndicator();

        diegetic.append(this.drawnIndicator, this.stanceIndicator, this.techniqueIndicator, ...this.woundIndicators);

        const objectivePanel = document.createElement('div');
        objectivePanel.className = 'hud-objective';
        objectivePanel.setAttribute('role', 'status');
        objectivePanel.setAttribute('aria-atomic', 'true');
        this.objective = document.createElement('p');
        this.objective.textContent = 'Find your footing. Your path awaits.';
        objectivePanel.appendChild(this.objective);

        this.feedback = document.createElement('div');
        this.feedback.className = 'hud-feedback';
        this.feedback.setAttribute('role', 'status');
        this.feedback.setAttribute('aria-atomic', 'true');

        const controls = document.createElement('div');
        controls.className = 'hud-controls';
        controls.setAttribute('aria-label', 'Keyboard and mouse controls');
        const hints = [
            ['WASD', 'Move'], ['Shift', 'Sprint'], ['LMB', 'Attack'],
            ['R', 'Commit'], ['RMB', 'Feint'], ['T', 'Parry'], ['F', 'Guard'],
            ['Q', 'Footwork'], ['X', 'Draw/Sheath'], ['V', 'Stance'],
            ['C', 'Technique'], ['Z', 'Standoff'], ['K', 'Skills'], ['Tab', 'Inventory'], ['Esc', 'Pause']
        ];
        for (const [key, action] of hints) {
            const hint = document.createElement('span');
            hint.className = 'hud-hint';
            const keycap = document.createElement('kbd');
            keycap.textContent = key;
            hint.append(keycap, document.createTextNode(action));
            controls.appendChild(hint);
        }

        this.container.append(style, this.vignetteElement, this.crosshair, diegetic, objectivePanel, this.feedback, controls);
    }

    private createStanceIndicator(): HTMLElement {
        const item = document.createElement('div');
        item.className = 'hud-diegetic-item';
        item.innerHTML = `
            <span class="hud-icon" aria-hidden="true">⚔</span>
            <div>
                <div class="hud-label">Stance</div>
                <div class="hud-value stance-value">Middle</div>
            </div>
        `;
        return item;
    }

    private createTechniqueIndicator(): HTMLElement {
        const item = document.createElement('div');
        item.className = 'hud-diegetic-item hidden';
        item.innerHTML = `
            <span class="hud-icon" aria-hidden="true">✦</span>
            <div>
                <div class="hud-label">Technique</div>
                <div class="hud-value technique-value">None</div>
            </div>
        `;
        return item;
    }

    private createDrawnIndicator(): HTMLElement {
        const item = document.createElement('div');
        item.className = 'hud-diegetic-item';
        item.innerHTML = `
            <span class="hud-icon" aria-hidden="true">☰</span>
            <div>
                <div class="hud-label">Blade</div>
                <div class="hud-value drawn-value">Sheathed</div>
            </div>
        `;
        return item;
    }

    private createWoundIndicators(): HTMLElement[] {
        const wounds = [
            { key: 'arm', icon: '💪', label: 'Arm' },
            { key: 'leg', icon: '🦵', label: 'Leg' },
            { key: 'torso', icon: '🫀', label: 'Torso' },
            { key: 'weapon', icon: '⚔', label: 'Blade' },
        ];
        return wounds.map(w => {
            const item = document.createElement('div');
            item.className = 'hud-diegetic-item hidden';
            item.dataset.wound = w.key;
            item.innerHTML = `
                <span class="hud-icon" aria-hidden="true">${w.icon}</span>
                <div>
                    <div class="hud-label">${w.label}</div>
                    <div class="hud-bar"><div class="hud-bar-fill" style="transform: scaleX(0);"></div></div>
                </div>
            `;
            return item;
        });
    }

    private onWorldStatus = (event: Event): void => {
        const detail = (event as CustomEvent<{ text?: unknown }>).detail;
        if (typeof detail?.text !== 'string') return;
        if (this.objective.textContent !== detail.text) {
            this.objective.textContent = detail.text;
            this.objective.parentElement!.classList.add('visible');
            setTimeout(() => this.objective.parentElement!.classList.remove('visible'), 8000);
        }
    };

    private onCombatFeedback = (event: Event): void => {
        const detail = (event as CustomEvent<{ text?: unknown; kind?: unknown }>).detail;
        if (typeof detail?.text !== 'string' || !detail.text.trim()) return;
        window.clearTimeout(this.feedbackTimer);
        this.feedback.textContent = detail.text;
        this.feedback.dataset.kind = typeof detail.kind === 'string' ? detail.kind : 'neutral';
        this.feedback.dataset.visible = 'true';
        this.feedbackTimer = window.setTimeout(() => {
            this.feedback.dataset.visible = 'false';
            this.feedback.textContent = '';
            this.feedbackTimer = undefined;
        }, 3000);
    };

    public init(): void {
        if (this.initialized) return;
        this.initialized = true;
        document.body.appendChild(this.container);
        window.addEventListener('world-status', this.onWorldStatus);
        window.addEventListener('combat-feedback', this.onCombatFeedback);
        this.update();
    }

    public update(): void {
        const combatSystem = (window as any).__RONIN_DEBUG__?.scene?.combatSystem;
        
        if (combatSystem) {
            const stanceEl = this.stanceIndicator.querySelector('.stance-value');
            if (stanceEl) {
                stanceEl.textContent = typeof combatSystem.getStanceStyleName === 'function'
                    ? combatSystem.getStanceStyleName()
                    : combatSystem.getStanceName().charAt(0).toUpperCase() + combatSystem.getStanceName().slice(1);
            }

            const techniqueEl = this.techniqueIndicator.querySelector('.technique-value');
            if (techniqueEl) {
                const tech = combatSystem.selectedTechnique;
                techniqueEl.textContent = tech === 'none' ? 'None' : tech.replace('_', ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
                this.techniqueIndicator.classList.toggle('hidden', tech === 'none');
            }

            const drawnEl = this.drawnIndicator.querySelector('.drawn-value');
            if (drawnEl) {
                drawnEl.textContent = combatSystem.drawn ? 'Drawn' : 'Sheathed';
            }

            this.crosshair.classList.toggle('attacking', combatSystem.phase === 2 || combatSystem.phase === 3 || combatSystem.phase === 4);
            this.crosshair.classList.toggle('parrying', combatSystem.phase === 6 && !combatSystem.blocking);
            this.crosshair.classList.toggle('blocking', combatSystem.phase === 6 && combatSystem.blocking);

            this.updateDistancePhase(combatSystem.getDistancePhase());
        }

        const staminaRatio = this.stats.getStaminaRatio();
        const composureRatio = this.stats.getComposureRatio();
        const healthRatio = this.stats.getHealthRatio();

        this.vignetteElement.style.opacity = String(Math.max(0, 1 - healthRatio / 0.4));

        for (const item of this.woundIndicators) {
            const key = item.dataset.wound!;
            const value = (this.stats as any).woundState?.[key] ?? 0;
            if (value > 0) {
                item.classList.remove('hidden');
                const fill = item.querySelector('.hud-bar-fill') as HTMLElement;
                if (fill) fill.style.transform = `scaleX(${value})`;
            } else {
                item.classList.add('hidden');
            }
        }

        if (this.stats.isExhausted()) {
            this.stanceIndicator.style.borderColor = 'rgba(180,80,40,.6)';
        } else if (this.stats.isPanicked()) {
            this.stanceIndicator.style.borderColor = 'rgba(180,100,40,.6)';
        } else {
            this.stanceIndicator.style.borderColor = 'rgba(120,90,60,.4)';
        }
    }

    private updateDistancePhase(phase: string): void {
        const stanceEl = this.stanceIndicator;
        stanceEl.dataset.distance = phase;
    }
}