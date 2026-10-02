export class ProgressionUI {
    private container: HTMLElement;
    private isVisible: boolean = false;
    
    private currentStats = {
        strength: 0,
        agility: 0,
        vitality: 0
    };
    
    private targetStats = {
        strength: 0,
        agility: 0,
        vitality: 0
    };
    
    private uiElements: { [key: string]: HTMLElement } = {};

    constructor() {
        this.container = document.createElement('div');
        this.container.id = 'progression-ui';
        this.container.style.position = 'absolute';
        this.container.style.top = '0';
        this.container.style.left = '0';
        this.container.style.width = '100%';
        this.container.style.height = '100%';
        this.container.style.pointerEvents = 'none';
        this.container.style.display = 'flex';
        this.container.style.flexDirection = 'column';
        this.container.style.justifyContent = 'center';
        this.container.style.alignItems = 'center';
        this.container.style.opacity = '0';
        this.container.style.transition = 'opacity 0.3s ease';
        this.container.style.background = 'rgba(0, 0, 0, 0.4)';
        this.container.style.fontFamily = "'Noto Serif JP', serif";
        this.container.style.color = '#e0d5c0';
        this.container.style.zIndex = '10'; // Ensure it is above other UI
        
        const title = document.createElement('h2');
        title.innerText = 'Organic Stats';
        title.style.marginBottom = '20px';
        title.style.letterSpacing = '4px';
        this.container.appendChild(title);

        this.createStatBar('strength', 'Strength');
        this.createStatBar('agility', 'Agility');
        this.createStatBar('vitality', 'Vitality');

        document.body.appendChild(this.container);

        // Listen for Tab key
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Tab') {
                e.preventDefault();
                this.show();
            }
        });
        
        window.addEventListener('keyup', (e) => {
            if (e.key === 'Tab') {
                e.preventDefault();
                this.hide();
            }
        });
    }

    private createStatBar(key: keyof typeof this.currentStats, labelText: string) {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.justifyContent = 'space-between';
        row.style.width = '300px';
        row.style.marginBottom = '10px';
        row.style.fontSize = '18px';

        const label = document.createElement('span');
        label.innerText = labelText;

        const value = document.createElement('span');
        value.innerText = '0.00';
        
        row.appendChild(label);
        row.appendChild(value);
        this.container.appendChild(row);

        this.uiElements[key] = value;
    }

    public show() {
        this.isVisible = true;
        this.container.style.opacity = '1';
    }

    public hide() {
        this.isVisible = false;
        this.container.style.opacity = '0';
    }

    private playerController: any = null;

    public subscribeLocal(playerController: any) {
        this.playerController = playerController;
        if (this.playerController) {
            const stats = this.playerController.getStats();
            this.currentStats.strength = stats.strength;
            this.currentStats.agility = stats.agility;
            this.currentStats.vitality = stats.vitality;
            this.targetStats.strength = stats.strength;
            this.targetStats.agility = stats.agility;
            this.targetStats.vitality = stats.vitality;
        }
    }

    public update(dt: number) {
        if (this.playerController) {
            const stats = this.playerController.getStats();
            this.targetStats.strength = stats.strength;
            this.targetStats.agility = stats.agility;
            this.targetStats.vitality = stats.vitality;
        }

        // Smooth interpolate
        const lerpFactor = 5.0 * dt;
        
        this.currentStats.strength += (this.targetStats.strength - this.currentStats.strength) * lerpFactor;
        this.currentStats.agility += (this.targetStats.agility - this.currentStats.agility) * lerpFactor;
        this.currentStats.vitality += (this.targetStats.vitality - this.currentStats.vitality) * lerpFactor;

        // Only update DOM if visible to save layout calculations
        if (this.isVisible) {
            this.uiElements['strength'].innerText = this.currentStats.strength.toFixed(2);
            this.uiElements['agility'].innerText = this.currentStats.agility.toFixed(2);
            this.uiElements['vitality'].innerText = this.currentStats.vitality.toFixed(2);
        }
    }
}
