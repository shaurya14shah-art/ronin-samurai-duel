import { SkillTreeSystem } from './SkillTreeSystem';
import { PlayerStats } from './PlayerStats';

export class SkillTreeUI {
    private container = document.createElement('div');
    private content = document.createElement('div');
    private isVisible = false;
    private returnPointer: HTMLElement | null = null;
    private returnFocus: HTMLElement | null = null;
    private unsubscribe?: () => void;
    private style?: HTMLStyleElement;

    constructor(private system: SkillTreeSystem, private playerStats: PlayerStats) {}

    public init(): void {
        if (this.container.isConnected) return;
        this.style = document.createElement('style');
        this.style.textContent = `
            #skilltree-ui { position:fixed; inset:5vh auto auto 50%; transform:translateX(-50%); width:min(740px,94vw); max-height:90vh; overflow:auto; padding:24px; box-sizing:border-box; background:#25231f; color:#e3d5ba; border:1px solid #85725a; z-index:1000; font:14px Georgia,serif; display:none; }
            #skilltree-ui h2 { margin:0 0 16px; font-size:24px; }
            #skilltree-ui button { font:inherit; color:inherit; border:1px solid #85725a; background:#302b25; padding:12px; cursor:pointer; text-align:left; }
            #skilltree-ui button:focus-visible { outline:2px solid #dac5a0; outline-offset:3px; }
            #skilltree-ui .skilltree-header { display:flex; justify-content:space-between; gap:12px; margin:16px 0; flex-wrap:wrap; }
            #skilltree-ui .skilltree-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:12px; }
            #skilltree-ui .skill-node { display:flex; flex-direction:column; gap:8px; }
            #skilltree-ui .skill-node.available { border-color:#b78062; }
            #skilltree-ui .skill-node.available:hover { background:#44352b; }
            #skilltree-ui .skill-node.unlocked { background:#3a3b30; }
            #skilltree-ui .skill-node:disabled { cursor:default; }
            #skilltree-ui .skill-node.locked { color:#b6aa97; border-color:#51483d; }
            #skilltree-ui .skill-node-desc { font:13px/1.5 system-ui,sans-serif; }
            #skilltree-ui .skill-node-cost { color:#cba080; font:12px system-ui,sans-serif; }
            #skilltree-ui .skilltree-stats { padding:12px; border:1px solid #51483d; line-height:1.8; margin-bottom:16px; }
        `;
        document.head.appendChild(this.style);
        this.container.id = 'skilltree-ui';
        this.container.style.display = 'none';
        this.container.setAttribute('role', 'dialog');
        this.container.setAttribute('aria-modal', 'true');
        this.container.setAttribute('aria-label', 'Training ledger');
        const title = document.createElement('h2');
        title.textContent = 'Training Ledger';
        const close = document.createElement('button');
        close.textContent = 'Return to practice · K / Esc';
        close.onclick = () => this.setVisible(false);
        this.container.append(title, close, this.content);
        for (const event of ['mousedown', 'mouseup', 'click', 'wheel']) {
            this.container.addEventListener(event, e => e.stopPropagation());
        }
        document.body.appendChild(this.container);
        window.addEventListener('keydown', this.handleKey, true);
        this.unsubscribe = this.system.onChange(() => {
            if (this.isVisible) this.render();
        });
    }

    private handleKey = (e: KeyboardEvent): void => {
        if (document.getElementById('react-forge-root')?.style.display === 'block' || document.querySelector('#react-forge-root [role="dialog"]')) return;
        if (!this.isVisible && ((e.target as HTMLElement)?.tagName === 'INPUT' || (e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable)) return;
        if (e.code === 'KeyK' && !e.repeat) {
            e.preventDefault();
            e.stopImmediatePropagation();
            this.setVisible(!this.isVisible);
        } else if (this.isVisible) {
            e.stopImmediatePropagation();
            if (e.code === 'Escape') {
                e.preventDefault();
                this.setVisible(false);
            } else if (e.code === 'Tab') {
                const buttons = Array.from(this.container.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
                const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
                e.preventDefault();
                buttons[(index + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
            }
        }
    };

    private setVisible(visible: boolean): void {
        if (visible && document.getElementById('inventory-ui')?.style.display === 'block') return;
        this.isVisible = visible;
        this.container.style.display = visible ? 'block' : 'none';
        if (visible) {
            this.returnPointer = document.pointerLockElement as HTMLElement | null;
            this.returnFocus = document.activeElement as HTMLElement | null;
            if (document.pointerLockElement) document.exitPointerLock();
            this.render();
            this.container.querySelector('button')?.focus();
        } else {
            this.returnFocus?.focus();
            try {
                const result = this.returnPointer?.requestPointerLock() as unknown;
                if (result && typeof (result as Promise<void>).catch === 'function') {
                    (result as Promise<void>).catch(() => {});
                }
            } catch {
                document.exitPointerLock?.();
            }
            this.returnPointer = null;
        }
    }

    private render(): void {
        const focusedId = (document.activeElement as HTMLElement)?.dataset.skill;
        this.content.replaceChildren();
        const header = document.createElement('div');
        header.className = 'skilltree-header';
        header.setAttribute('aria-live', 'polite');
        header.textContent = `Level ${this.playerStats.level} · ${this.playerStats.experience}/${this.playerStats.level * 1000} XP · ${this.system.getAvailablePoints()} points · +2 per level`;
        const stats = document.createElement('div');
        stats.className = 'skilltree-stats';
        const st = this.playerStats.baseStats;
        stats.textContent = `Strength ${st.strength} · Agility ${st.agility} · Vitality ${st.vitality} · Endurance ${st.endurance} | Health ${this.playerStats.maxHp} · Stamina ${this.playerStats.maxStamina} · Composure ${this.playerStats.maxComposure}. Recovery is reduced by low composure. Choose a foundation, then its technique. Points cannot be refunded.`;
        const grid = document.createElement('div');
        grid.className = 'skilltree-grid';
        const nodes = this.system.getNodes();
        for (const node of nodes) {
            const unlocked = this.system.isNodeUnlocked(node.id);
            const available = this.system.canUnlockNode(node.id);
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.skill = node.id;
            button.className = `skill-node ${unlocked ? 'unlocked' : available ? 'available' : 'locked'}`;
            button.disabled = !available;
            const name = document.createElement('strong');
            name.textContent = node.name;
            const description = document.createElement('span');
            description.className = 'skill-node-desc';
            description.textContent = node.description;
            const cost = document.createElement('span');
            cost.className = 'skill-node-cost';
            const missing = node.requirements.filter(id => !this.system.isNodeUnlocked(id));
            cost.textContent = unlocked ? 'Learned' : `${node.cost} points · ${missing.length ? 'Requires ' + missing.map(id => nodes.find(n => n.id === id)?.name ?? id).join(', ') : available ? 'Learn now' : 'Earn more points by leveling'}`;
            button.append(name, description, cost);
            button.onclick = () => this.system.unlockNode(node.id);
            grid.appendChild(button);
        }
        this.content.append(header, stats, grid);
        if (focusedId) {
            const next = Array.from(grid.querySelectorAll<HTMLButtonElement>('button')).find(button => button.dataset.skill === focusedId && !button.disabled);
            (next ?? this.container.querySelector('button'))?.focus();
        }
    }

    public dispose(): void {
        if (this.isVisible) this.setVisible(false);
        window.removeEventListener('keydown', this.handleKey, true);
        this.unsubscribe?.();
        this.style?.remove();
        this.container.remove();
    }
}
