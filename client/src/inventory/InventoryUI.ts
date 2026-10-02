import { InventorySystem } from './InventorySystem';

export class InventoryUI {
    private inventorySystem: InventorySystem;
    private container: HTMLElement;
    private grid: HTMLElement;
    private isVisible: boolean = false;
    private returnPointer: HTMLElement | null = null;
    
    // An external equip callback if we need one, but the system calls its own.
    private onEquipCallback: (weapon: any) => void = () => {};

    constructor(inventorySystem: InventorySystem, onEquip: (weapon: any) => void) {
        this.inventorySystem = inventorySystem;
        this.onEquipCallback = onEquip;
        this.container = document.createElement('div');
        this.grid = document.createElement('div');
    }

    public init(): void {
        if (this.container.isConnected) return;
        this.createStyles();
        this.buildUI();
        this.setupEventListeners();

        // Sync with InventorySystem
        this.inventorySystem.setCallbacks(
            (weapon) => this.render(),
            (weapon) => {
                this.render();
                if (weapon) {
                    this.onEquipCallback(weapon);
                }
            }
        );
    }

    private createStyles(): void {
        const style = document.createElement('style');
        style.textContent = `
            #inventory-ui {
                position: absolute;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%);
                background: rgba(20, 20, 20, 0.9);
                border: 2px solid #555;
                border-radius: 8px;
                padding: 20px;
                width: 400px;
                display: none;
                z-index: 1000;
                color: #fff;
                font-family: 'Courier New', Courier, monospace;
            }
            #inventory-ui h2 {
                text-align: center;
                margin-top: 0;
                border-bottom: 1px solid #555;
                padding-bottom: 10px;
                text-transform: uppercase;
            }
            .inventory-grid {
                display: grid;
                grid-template-columns: repeat(4, 1fr);
                gap: 10px;
                margin-top: 20px;
            }
            .inventory-slot {
                background: #333;
                border: 1px solid #666;
                height: 80px;
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                cursor: pointer;
                border-radius: 4px;
                transition: background 0.2s, border-color 0.2s;
                user-select: none;
            }
            .inventory-slot:hover {
                background: #444;
            }
            .inventory-slot.active {
                border-color: #ffaa00;
                background: #554422;
                box-shadow: 0 0 8px #ffaa00;
            }
            .inventory-slot.empty {
                cursor: default;
                color: #777;
            }
            .inventory-slot .weapon-name {
                font-size: 12px;
                font-weight: bold;
                text-align: center;
                padding: 0 4px;
                word-break: break-word;
            }
            .inventory-slot .weapon-type {
                font-size: 10px;
                color: #aaa;
                margin-top: 4px;
                text-transform: uppercase;
            }
            .inventory-hint {
                text-align: center;
                font-size: 12px;
                color: #aaa;
                margin-top: 20px;
            }
            #inventory-ui { background:#25231f; color:#e3d5ba; border-color:#85725a; width:min(600px,94vw); max-height:85vh; overflow:auto; }
            #inventory-ui .inventory-grid { grid-template-columns:repeat(3,1fr); }
            #inventory-ui .inventory-slot { min-height:110px; background:#302b25; border-color:#655342; }
            #inventory-ui .inventory-slot.active { background:#49382c; border-color:#b78062; box-shadow:none; }
            #inventory-ui .inventory-slot:focus-visible { outline:2px solid #dac5a0; }
        `;
        document.head.appendChild(style);
    }

    private buildUI(): void {
        this.container.id = 'inventory-ui';
        
        const title = document.createElement('h2');
        title.textContent = 'Satchel';
        this.container.appendChild(title);

        this.grid.className = 'inventory-grid';
        this.container.appendChild(this.grid);

        const hint = document.createElement('button');
        hint.className = 'inventory-hint';
        hint.textContent = 'Return · TAB';
        hint.onclick = () => this.toggleVisibility();
        this.container.appendChild(hint);

        document.body.appendChild(this.container);
        this.render();
    }

    private setupEventListeners(): void {
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Tab' && !e.repeat) {
                e.preventDefault(); // Prevent default focus switching
                this.toggleVisibility();
            }
        });
    }

    private toggleVisibility(): void {
        if (document.getElementById('skilltree-ui')?.style.display === 'block' || document.querySelector('#react-forge-root [role="dialog"], #react-forge-root [class*="fixed"]')) return;
        this.isVisible = !this.isVisible;
        this.container.style.display = this.isVisible ? 'block' : 'none';
        if (this.isVisible) {
            this.returnPointer = document.pointerLockElement as HTMLElement | null;
            if (this.returnPointer) document.exitPointerLock();
            this.render();
        } else {
            try {
                const result = this.returnPointer?.requestPointerLock();
                if (result) result.catch(() => {});
            } catch {}
            this.returnPointer = null;
        }
    }

    private render(): void {
        this.grid.innerHTML = '';
        const weapons = this.inventorySystem.getWeapons();
        const activeIndex = this.inventorySystem.getActiveIndex();

        // Create 12 slots for the grid
        const TOTAL_SLOTS = Math.max(12, weapons.length);

        for (let i = 0; i < TOTAL_SLOTS; i++) {
            const slot = document.createElement('div');
            slot.className = 'inventory-slot';
            
            if (i < weapons.length) {
                const weapon = weapons[i];
                if (i === activeIndex) {
                    slot.classList.add('active');
                }
                
                const nameEl = document.createElement('div');
                nameEl.className = 'weapon-name';
                nameEl.textContent = weapon.name;
                
                const typeEl = document.createElement('div');
                typeEl.className = 'weapon-type';
                typeEl.textContent = `${weapon.stats.damage} dmg · ${weapon.stats.speed.toFixed(2)}× speed · ${weapon.stats.weight.toFixed(2)} kg`;
                
                slot.appendChild(nameEl);
                slot.appendChild(typeEl);

                slot.addEventListener('click', () => {
                    this.inventorySystem.equipWeapon(i);
                    this.toggleVisibility(); // Optional: close inventory after equipping
                });
            } else {
                slot.classList.add('empty');
                slot.textContent = 'Empty';
            }

            this.grid.appendChild(slot);
        }
    }
}
