"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.Intrusion = void 0;
const discord_js_1 = require("discord.js");
const simplediscordbot_1 = require("@spatulox/simplediscordbot");
const discord_module_1 = require("@spatulox/discord-module");
const AutomatonIntrusionDiscord_1 = require("../../../sub_games/AutomatonIntrusion/AutomatonIntrusionDiscord");
const AutomatonIntrusionCounter_1 = require("../../../sub_games/AutomatonIntrusion/AutomatonIntrusionCounter");
const HDFR_1 = require("../../../utils/hdfr_list/HDFR");
const MessageManager_1 = require("../../../../../share/managers/MessageManager");
const Counter_1 = require("../../hdfr_public_functionnalities/Counter");
const CounterIntrusion_1 = require("./CounterIntrusion");
const GlobalIntrusion_1 = require("./GlobalIntrusion");
const HDFREmojis_1 = require("../../../utils/hdfr_list/HDFREmojis");
const GlobalMemberManager_1 = require("../../../../../share/managers/GlobalMemberManager");
const BotType_1 = require("../../../../../share/BotType");
const BaseAutomatonIntrusion_1 = require("../../../sub_games/AutomatonIntrusion/BaseAutomatonIntrusion");
class Intrusion extends discord_module_1.MultiModule {
    get events() {
        return {
            [discord_js_1.Events.MessageCreate]: (message) => { this.handleMessage(message); },
            [discord_js_1.Events.MessageReactionAdd]: (reaction, user) => { this.handleReaction(reaction, user); }
        };
    }
    constructor() {
        super();
        this.name = Intrusion.NAME;
        this.description = "Gère les intrusions Automaton (Discord & Compteur)";
        this.globalIntrusionClass = new GlobalIntrusion_1.GlobalIntrusion();
        this.subModules = [
            Intrusion.counterIntrusionClass,
            this.globalIntrusionClass
        ];
        this.initializeCounterIntrusion();
    }
    static get discordActive() { var _a; return !!((_a = this.discordIntrusion) === null || _a === void 0 ? void 0 : _a.isHacked); }
    static get counterActive() { var _a; return !!((_a = this.counterIntrusion) === null || _a === void 0 ? void 0 : _a.isHacked); }
    /**
     * Date à partir de laquelle une nouvelle intrusion globale peut démarrer, ou null si c'est déjà
     * le cas. Le compte à rebours part de la FIN de l'intrusion précédente, pas de son début : une
     * intrusion peut durer jusqu'à un jour (timeout de AutomatonIntrusionDiscord).
     */
    static get nextGlobalIntrusion() {
        const until = Intrusion.globalCooldownUntil;
        return until && until.getTime() > Date.now() ? until : null;
    }
    /** Arme la fenêtre pendant laquelle aucune nouvelle intrusion globale ne peut démarrer */
    static armGlobalCooldown() {
        Intrusion.globalCooldownUntil = new Date(Date.now() + Intrusion.GLOBAL_COOLDOWN_MS);
    }
    /** Le parent coupé, handleMessage ne tourne plus : une intrusion en cours deviendrait insoluble */
    toggle() {
        super.toggle();
        if (!this.enabled) {
            void Intrusion.stopAllIntrusions();
        }
    }
    disable(interaction) {
        super.disable(interaction);
        void Intrusion.stopAllIntrusions();
    }
    static stopAllIntrusions() {
        return __awaiter(this, void 0, void 0, function* () {
            yield Promise.all([Intrusion.stopGlobalIntrusion(), Intrusion.stopCounterIntrusion()]);
        });
    }
    /** Arrête l'intrusion globale en cours, s'il y en a une (module désactivé) */
    static stopGlobalIntrusion() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (!Intrusion.discordActive)
                return;
            simplediscordbot_1.Bot.log.info(simplediscordbot_1.EmbedManager.description("Intrusion globale arrêtée : module désactivé"));
            yield ((_a = Intrusion.discordIntrusion) === null || _a === void 0 ? void 0 : _a.endHack(false, true));
        });
    }
    /** Arrête l'intrusion du compteur en cours, s'il y en a une (module désactivé) */
    static stopCounterIntrusion() {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (!Intrusion.counterActive)
                return;
            simplediscordbot_1.Bot.log.info(simplediscordbot_1.EmbedManager.description("Intrusion du compteur arrêtée : module désactivé"));
            yield ((_a = Intrusion.counterIntrusion) === null || _a === void 0 ? void 0 : _a.endHack(false, true));
        });
    }
    /** Vérifie si un maraudeur peut spawn dans le compteur */
    static get canSpawnCounter() {
        if (!this.counterIntrusionClass.enabled) {
            return false;
        }
        if (Intrusion.counterActive) {
            return false;
        }
        // Minimum 20 message before spawning another intrusion
        const msgAboveMaxMessage = simplediscordbot_1.BotEnv.dev ? true : Intrusion._counterMsgCount >= Intrusion.MAX_COUNTER_MSGS;
        if (msgAboveMaxMessage) {
            return true;
        }
        Intrusion._counterMsgCount++;
        return false;
    }
    /** Reset compteur après spawn réussi */
    static resetCounterSpawn() {
        Intrusion._counterMsgCount = 0;
    }
    handleReaction(reaction, user) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (user.bot)
                return;
            if (!Intrusion.discordActive && !Intrusion.counterActive) {
                return;
            }
            if (reaction.emoji.name === '💥') {
                const maraudeurId = (_a = HDFREmojis_1.HDFREmoji.maraudeur.match(/<:.+?(\d+)>/)) === null || _a === void 0 ? void 0 : _a[1];
                const reaction1 = reaction.message.reactions.cache.find(r => r.emoji.id === maraudeurId);
                if (reaction1) {
                    yield reaction1.remove();
                    yield reaction.users.remove(user.id);
                }
            }
        });
    }
    // 📨 Points d'entrée publics
    handleMessage(message) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (!this.enabled)
                return;
            if (message.guildId != HDFR_1.HDFR.guildID)
                return;
            (_a = Intrusion.discordIntrusion) === null || _a === void 0 ? void 0 : _a.handleMessage(message);
            // Check for the counter channel or threads in the counter channel
            if (message.channel.id == HDFR_1.HDFR.channel.compteur || (message.channel.isThread() && message.channel.parentId === HDFR_1.HDFR.channel.compteur)) {
                yield this.handleCounterIntrusion(message);
                return;
            }
            yield this.handleDiscordIntrusion(message);
        });
    }
    // 🎮 Logique Discord Intrusion (2%)
    handleDiscordIntrusion(message) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c;
            // Handle the stratagem resolution
            if (Intrusion.discordActive) {
                if (message.channel.isThread() && message.channel.id == ((_b = (_a = Intrusion.discordIntrusion) === null || _a === void 0 ? void 0 : _a.thread) === null || _b === void 0 ? void 0 : _b.id)) {
                    (_c = Intrusion.discordIntrusion) === null || _c === void 0 ? void 0 : _c.handleStratagemInput(message, true, true);
                }
                return;
            }
            // Trigger the Intrusion
            // 1. Vérifications préalables
            if (!this.canTriggerDiscord(message))
                return;
            // 2. Spawn + setup
            const guild = yield simplediscordbot_1.GuildManager.find(HDFR_1.HDFR.guildID);
            if (!guild)
                return;
            const member = yield this.fetchMember(guild, message.author.id);
            if (!member || GlobalMemberManager_1.GlobalMemberManager.HDFR.isStaff(member) || Intrusion.discordActive)
                return;
            // 3. Création & déclenchement
            yield this.createDiscordIntrusion(guild, Intrusion.authorName(message));
        });
    }
    static determineCounterIntrusion(message) {
        return __awaiter(this, void 0, void 0, function* () {
            // Since it's kinda hard to sync everything between the Counter Module dans le IntrusionModule, we separate this ad call it from the Counter Module.
            if (!this.canSpawnCounter)
                return;
            const probability = AutomatonIntrusionCounter_1.AutomatonIntrusionCounter.CURRENT_PROBA;
            const canSpawn = simplediscordbot_1.BotEnv.dev ? Math.random() > probability : Math.random() < probability;
            if (!canSpawn)
                return;
            yield this.launchCounterIntrusion(Intrusion.authorName(message));
        });
    }
    /** Nom du membre accusé d'avoir laissé entrer l'Automaton */
    static authorName(message) {
        var _a, _b;
        return (_b = (_a = message.member) === null || _a === void 0 ? void 0 : _a.nickname) !== null && _b !== void 0 ? _b : message.author.displayName;
    }
    /** Lance l'intrusion du compteur, sans tirage ni vérification : c'est à l'appelant de les faire */
    static launchCounterIntrusion(author) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            try {
                Intrusion.lastCounterMarauder = new Date();
                const result = yield Intrusion.counterIntrusion.triggerBreach(author, Counter_1.Counter.COUNT);
                if (result !== false) {
                    this.resetCounterSpawn();
                    Intrusion.counterIntrusion.startDecrementTimer(Counter_1.Counter.COUNT);
                }
            }
            catch (error) {
                simplediscordbot_1.Bot.log.info(simplediscordbot_1.EmbedManager.error(`Counter Intrusion failed: ${error}`));
                (_a = Intrusion.counterIntrusion) === null || _a === void 0 ? void 0 : _a.endHack(false);
            }
        });
    }
    // 🤖 Déclenchement manuel (boutons du Debug Panel)
    /**
     * Lance une intrusion globale sans tirage ni cooldown. Le contrôle des droits est fait par
     * l'appelant.
     * @returns null si l'intrusion est lancée, sinon la raison du refus
     */
    forceGlobalIntrusion(technicianId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d;
            if (!this.enabled || !this.globalIntrusionClass.enabled) {
                return `The ${this.globalIntrusionClass.name} module is disabled`;
            }
            const guild = yield simplediscordbot_1.GuildManager.find(HDFR_1.HDFR.guildID);
            if (!guild)
                return "The server was not found";
            // Après l'await : un double clic ne doit pas écraser l'intrusion qui vient de démarrer
            if (Intrusion.discordActive)
                return "A global intrusion is already running";
            yield this.createDiscordIntrusion(guild, (_b = (_a = simplediscordbot_1.Bot.client.user) === null || _a === void 0 ? void 0 : _a.displayName) !== null && _b !== void 0 ? _b : Intrusion.NAME);
            if (!Intrusion.discordActive)
                return "The global intrusion could not start, see the logs";
            Intrusion.logForced(technicianId, "globale", (_d = (_c = Intrusion.discordIntrusion) === null || _c === void 0 ? void 0 : _c.AutomatonMessage) === null || _d === void 0 ? void 0 : _d.url);
            return null;
        });
    }
    /**
     * Lance une intrusion du compteur sans tirage ni minimum de messages. Le contrôle des droits est
     * fait par l'appelant.
     * @returns null si l'intrusion est lancée, sinon la raison du refus
     */
    forceCounterIntrusion(technicianId) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d;
            if (!this.enabled || !Intrusion.counterIntrusionClass.enabled) {
                return `The ${Intrusion.counterIntrusionClass.name} module is disabled`;
            }
            // Sans lui, le décompte du maraudeur ne serait pas suivi
            if (!((_a = discord_module_1.ModuleRegistry.getModule(Counter_1.Counter.NAME)) === null || _a === void 0 ? void 0 : _a.enabled)) {
                return `The ${Counter_1.Counter.NAME} module is disabled`;
            }
            if (!Intrusion.counterIntrusion || !Counter_1.Counter.COUNT)
                return "The counter is not loaded yet or is at 0";
            if (Intrusion.counterActive)
                return "A counter intrusion is already running";
            yield Intrusion.launchCounterIntrusion((_c = (_b = simplediscordbot_1.Bot.client.user) === null || _b === void 0 ? void 0 : _b.displayName) !== null && _c !== void 0 ? _c : Intrusion.NAME);
            if (!Intrusion.counterActive)
                return "The counter intrusion could not start, see the logs";
            Intrusion.logForced(technicianId, "du compteur", (_d = Intrusion.counterIntrusion.AutomatonMessage) === null || _d === void 0 ? void 0 : _d.url);
            return null;
        });
    }
    static logForced(technicianId, type, url) {
        const embed = simplediscordbot_1.EmbedManager.create();
        embed.setTitle("Intrusion Automaton déclenchée manuellement");
        embed.setDescription(`<@${technicianId}> a déclenché une intrusion ${type} depuis le Debug Panel : ${url !== null && url !== void 0 ? url : "N/A"}`);
        simplediscordbot_1.Bot.log.info(embed);
        MessageManager_1.MessageManager.sendToAdminChannel(embed, BotType_1.BotType.HDFR);
    }
    // ⚙️ Logique Compteur Intrusion (6% jour / 4% nuit)
    handleCounterIntrusion(message) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            if (Intrusion.counterActive) {
                (_a = Intrusion.counterIntrusion) === null || _a === void 0 ? void 0 : _a.handleMessage(message);
                return;
            }
        });
    }
    // 🛠️ Initialisation
    initializeCounterIntrusion() {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                Intrusion.counterIntrusion = new AutomatonIntrusionCounter_1.AutomatonIntrusionCounter(Counter_1.Counter.counterChannel, {
                    onHackStart: (_stratagem, _code, member) => this.logCounterStart(member),
                    onHackEnd: (success, message, cancelled) => this.logCounterEnd(success, message, cancelled),
                    onHackWarning: (message, str) => this.logCounterWarning(message, str),
                    onWrongStratagemStep: this.handleWrongStep.bind(this)
                });
                return !!Intrusion.counterIntrusion;
            }
            catch (error) {
                simplediscordbot_1.Bot.log.info(simplediscordbot_1.EmbedManager.error(`Counter init failed: ${error}`));
                return false;
            }
        });
    }
    // 📊 Callbacks unifiés
    createDiscordIntrusion(guild, author) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            Intrusion.discordIntrusion = new AutomatonIntrusionDiscord_1.AutomatonIntrusionDiscord(guild, {
                onHackStart: (_stratagem, _code, member) => this.logDiscordStart(member),
                onHackEnd: (success, message, cancelled) => this.logDiscordEnd(success, message, cancelled),
                onWrongStratagemStep: this.handleWrongStep.bind(this)
            });
            try {
                Intrusion.lastGlobalMarauder = new Date();
                // Garde-fou : si triggerBreach échoue sans passer par onHackEnd, le cooldown est quand
                // même armé. Il est réarmé à la vraie fin de l'intrusion dans logDiscordEnd().
                Intrusion.armGlobalCooldown();
                yield Intrusion.discordIntrusion.triggerBreach(author);
            }
            catch (error) {
                simplediscordbot_1.Bot.log.info(simplediscordbot_1.EmbedManager.error(`Discord Intrusion failed: ${error}`));
                (_a = Intrusion.discordIntrusion) === null || _a === void 0 ? void 0 : _a.endHack(false);
            }
        });
    }
    logDiscordStart(member) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d;
            const details = {
                author: member,
                channelUrl: (_b = (_a = Intrusion.discordIntrusion) === null || _a === void 0 ? void 0 : _a.AutomatonMessage) === null || _b === void 0 ? void 0 : _b.url,
                threadUrl: (_d = (_c = Intrusion.discordIntrusion) === null || _c === void 0 ? void 0 : _c.thread) === null || _d === void 0 ? void 0 : _d.url
            };
            const embed = this.createStartEmbed("Discord", details);
            yield MessageManager_1.MessageManager.sendToAdminChannel(embed, BotType_1.BotType.HDFR);
            simplediscordbot_1.Bot.log.info(embed);
        });
    }
    logCounterStart(member) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d;
            const details = {
                author: member,
                channelUrl: (_b = (_a = Intrusion.counterIntrusion) === null || _a === void 0 ? void 0 : _a.AutomatonMessage) === null || _b === void 0 ? void 0 : _b.url,
                threadUrl: (_d = (_c = Intrusion.counterIntrusion) === null || _c === void 0 ? void 0 : _c.thread) === null || _d === void 0 ? void 0 : _d.url
            };
            const embed = this.createStartEmbed("Compteur", details);
            simplediscordbot_1.Bot.log.info(embed);
        });
    }
    logCounterWarning(message, str) {
        return __awaiter(this, void 0, void 0, function* () {
            yield MessageManager_1.MessageManager.replyAndDeleteReply(message, str);
        });
    }
    logDiscordEnd(success_1, automatonMessage_1) {
        return __awaiter(this, arguments, void 0, function* (success, automatonMessage, cancelled = false) {
            const embed = cancelled
                ? BaseAutomatonIntrusion_1.BaseAutomatonIntrusion.defenseProtocolEmbed()
                : this.createEndEmbed(success, "Discord");
            if (automatonMessage) {
                yield automatonMessage.reply(simplediscordbot_1.EmbedManager.toMessage(embed));
            }
            // Point de passage unique de toutes les fins (succès, échec, timeout) : c'est ici que
            // démarrent réellement les 45 minutes avant la prochaine intrusion.
            Intrusion.armGlobalCooldown();
            Intrusion.discordIntrusion = null;
        });
    }
    logCounterEnd(success_1, automatonMessage_1) {
        return __awaiter(this, arguments, void 0, function* (success, automatonMessage, cancelled = false) {
            const embed = cancelled
                ? BaseAutomatonIntrusion_1.BaseAutomatonIntrusion.defenseProtocolEmbed()
                : this.createEndEmbed(success, "Compteur", Counter_1.Counter.COUNT);
            if (automatonMessage) {
                yield automatonMessage.reply(simplediscordbot_1.EmbedManager.toMessage(embed));
            }
            else {
                yield simplediscordbot_1.Bot.message.send(Counter_1.Counter.counterChannel, embed);
                yield simplediscordbot_1.Bot.message.send(Counter_1.Counter.counterChannel, Counter_1.Counter.COUNT.toString());
            }
        });
    }
    handleWrongStep(message, reason, autoDelete) {
        return __awaiter(this, void 0, void 0, function* () {
            const embed = simplediscordbot_1.EmbedManager.create().setTitle("⚠️").setDescription(reason);
            const reply = yield message.reply(simplediscordbot_1.EmbedManager.toMessage(embed));
            if (autoDelete) {
                setTimeout(() => {
                    try {
                        reply.deletable && reply.delete();
                    }
                    catch (e) {
                        console.error(`handleWrongStratagemStep : ${e}`);
                    }
                }, simplediscordbot_1.Time.second.SEC_10.toMilliseconds());
            }
        });
    }
    // 🏗️ Helpers
    canTriggerDiscord(message) {
        if (!this.globalIntrusionClass.enabled) {
            return false;
        }
        if (Intrusion.nextGlobalIntrusion) {
            return false;
        }
        const calculatedProba = simplediscordbot_1.BotEnv.dev ? Math.random() >= AutomatonIntrusionDiscord_1.AutomatonIntrusionDiscord.PROBA : Math.random() <= AutomatonIntrusionDiscord_1.AutomatonIntrusionDiscord.PROBA;
        const bool = calculatedProba &&
            !Intrusion.discordActive &&
            !message.author.bot &&
            message.guildId === HDFR_1.HDFR.guildID &&
            AutomatonIntrusionDiscord_1.AutomatonIntrusionDiscord.authorizedChannelsToDetectActivity.includes(message.channel.id);
        //console.log(bool)
        return bool;
    }
    fetchMember(guild, userId) {
        return __awaiter(this, void 0, void 0, function* () {
            return yield guild.members.fetch(userId).catch(() => null);
        });
    }
    createStartEmbed(type, details) {
        const embed = simplediscordbot_1.EmbedManager.create().setTitle("🚨 Automaton Intrusion");
        embed.setDescription(`Nouvelle intrusion ${type.toLowerCase()} détectée :`);
        simplediscordbot_1.EmbedManager.fields(embed, [
            { name: "Auteur", value: details.author },
            { name: "Channel", value: details.channelUrl || "N/A" },
            { name: "Thread", value: details.threadUrl || "N/A" }
        ]);
        return embed;
    }
    createEndEmbed(success, type, count) {
        const embed = simplediscordbot_1.EmbedManager.create();
        if (success) {
            embed.setTitle("💥 Automaton détruit !");
            embed.setDescription(`Félicitations, l'automaton ${type.toLowerCase()} a été éliminé !`);
            if (count !== undefined) {
                embed.setDescription(`Félicitations, vous avez détruit l'automaton infiltré, malheureusement lors de l'explosion les backups se sont détruits, il faut recommencer le compteur à partir de ${count}`);
            }
        }
        else {
            embed.setColor(simplediscordbot_1.SimpleColor.error);
            embed.setTitle("😱 L'Automaton survit !");
            embed.setDescription(`L'intrusion ${type.toLowerCase()} n'a pas été stoppée...`);
        }
        return embed;
    }
}
exports.Intrusion = Intrusion;
Intrusion.NAME = "Automaton Intrusion";
Intrusion.counterIntrusionClass = new CounterIntrusion_1.CounterIntrusion();
// Instances singleton
Intrusion.discordIntrusion = null;
Intrusion.counterIntrusion = null;
// Rate limiting & spawning
Intrusion.MAX_COUNTER_MSGS = 20;
Intrusion._counterMsgCount = 0;
/** Délai minimum entre la FIN d'une intrusion globale et le début de la suivante */
Intrusion.GLOBAL_COOLDOWN_MS = simplediscordbot_1.Time.minute.MIN_45.toMilliseconds();
Intrusion.globalCooldownUntil = null;
// Tracking
Intrusion.lastGlobalMarauder = null;
Intrusion.lastCounterMarauder = null;
