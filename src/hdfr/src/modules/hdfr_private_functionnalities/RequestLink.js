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
exports.RequestLink = void 0;
const discord_module_1 = require("@spatulox/discord-module");
const discord_js_1 = require("discord.js");
const simplediscordbot_1 = require("@spatulox/simplediscordbot");
const HDFRChannelID_1 = require("../../utils/hdfr_list/HDFRChannelID");
const HDFRRoles_1 = require("../../utils/hdfr_list/HDFRRoles");
const HandlersPath_1 = require("../../../../share/HandlersPath");
const BotType_1 = require("../../../../share/BotType");
const GlobalMemberManager_1 = require("../../../../share/managers/GlobalMemberManager");
const rateLimiter_1 = require("../../utils/rateLimiter");
/**
 * `/lien` : un utilisateur demande à poster un lien, la modération valide ou refuse.
 *
 * La demande vit entièrement dans le message de modération, ce qui permet de la traiter même après
 * un redémarrage du bot :
 * - auteur et salon cible sont encodés dans le customId des boutons
 *   (`requestLink:confirm:<userId>:<channelId>`, bien en dessous des 100 caractères autorisés) ;
 * - pseudo, lien, raison et lien de contexte, trop longs pour un customId, sont chacun dans un
 *   TextDisplay portant un id de composant fixe, relu au clic.
 *
 * Le quota (MAX_REQUESTS par WINDOW_MS) n'est gardé qu'en mémoire, pour ne stocker aucun ID de membre
 * sur l'hôte : un redémarrage remet les compteurs à zéro, sans effet sur les demandes en attente.
 */
class RequestLink extends discord_module_1.Module {
    get events() {
        return {};
    }
    constructor() {
        super();
        this.name = RequestLink.static_name;
        this.description = "Demande à la modération de valider un lien avant de le poster";
        this.limiter = new rateLimiter_1.SlidingWindowLimiter(RequestLink.MAX_REQUESTS, RequestLink.WINDOW_MS);
        // Même module désactivé : les ID ne doivent pas rester en mémoire au-delà de la fenêtre
        // (engagement de PRIVACY_POLICY.md)
        setInterval(() => this.limiter.purge(), RequestLink.PURGE_INTERVAL_MS);
    }
    // Rôle pingé à chaque nouvelle demande : Police Militaire en prod, technicien en dev (le rôle de
    // modération n'existe pas sur le serveur de test).
    static get PING_ROLE() {
        return simplediscordbot_1.BotEnv.dev ? HDFRRoles_1.HDFRRoles.technicien_debug : HDFRRoles_1.HDFRRoles.moderator;
    }
    static get instance() {
        return discord_module_1.ModuleRegistry.getModule(RequestLink.static_name);
    }
    static isEnabled() {
        var _a, _b;
        return (_b = (_a = this.instance) === null || _a === void 0 ? void 0 : _a.enabled) !== null && _b !== void 0 ? _b : false;
    }
    static send_confirmation(interaction) {
        return __awaiter(this, void 0, void 0, function* () {
            const module = this.instance;
            if (!(module === null || module === void 0 ? void 0 : module.enabled)) {
                yield interaction.reply(this.ephemeral(simplediscordbot_1.ComponentManager.error("Cette commande est désactivée")));
                return;
            }
            const request = {
                userId: interaction.user.id,
                username: interaction.user.username,
                channelId: interaction.channelId,
                link: interaction.options.getString("lien", true),
                reason: interaction.options.getString("raison", true),
                contextUrl: null,
            };
            if (!this.isValidLink(request.link)) {
                yield interaction.reply(this.ephemeral(simplediscordbot_1.ComponentManager.error("Le lien fourni n'est pas un lien valide. Il doit commencer par `http://` ou `https://`, sans espace.")));
                return;
            }
            // Les techniciens ne sont pas soumis au quota (tests, dépannage).
            const unlimited = interaction.member instanceof discord_js_1.GuildMember && GlobalMemberManager_1.GlobalMemberManager.HDFR.isTechnician(interaction.member);
            if (!unlimited && !module.limiter.consume(request.userId)) {
                yield interaction.reply(this.ephemeral(simplediscordbot_1.ComponentManager.error(`Vous avez atteint la limite de ${this.MAX_REQUESTS} demandes de lien par 24 h.\n` +
                    `Prochaine demande possible ${this.relativeTime(module.limiter.blockedUntil(request.userId))}.`)));
                return;
            }
            // Acquittement : la recherche du contexte et l'envoi peuvent dépasser les 2 s surveillées par
            // ErrorGuard. Les flags sont fixés ici, `editReply` n'a plus qu'à ajouter IsComponentsV2.
            yield interaction.deferReply({ flags: discord_js_1.MessageFlags.Ephemeral });
            request.contextUrl = yield this.findContextUrl(interaction);
            // Seul le rôle Police Militaire peut être pingé : la raison est saisie librement et pourrait
            // contenir `@everyone` ou d'autres mentions.
            const sent = yield simplediscordbot_1.Bot.message.send(HDFRChannelID_1.HDFRChannelID.alert, Object.assign(Object.assign({}, simplediscordbot_1.ComponentManager.toMessage(this.createModoMessage(request))), { allowedMentions: { parse: [], roles: [this.PING_ROLE] } }));
            if (!sent) {
                // La demande n'est jamais arrivée : elle ne doit pas coûter de quota.
                if (!unlimited)
                    module.limiter.refund(request.userId);
                yield interaction.editReply(this.deferredReply(simplediscordbot_1.ComponentManager.error("Impossible de transmettre la demande à la modération")));
                return;
            }
            yield interaction.editReply(this.deferredReply(this.createUserMessage(unlimited ? null : module.limiter, request.userId)));
        });
    }
    static send_answer(interaction, confirmation) {
        return __awaiter(this, void 0, void 0, function* () {
            // Acquittement immédiat : la vérification du salon et l'envoi du lien peuvent dépasser les
            // 2 s surveillées par ErrorGuard.
            yield interaction.deferUpdate();
            const request = this.parseRequest(interaction);
            if (!request) {
                yield interaction.followUp(this.ephemeral(simplediscordbot_1.ComponentManager.error("Demande illisible : impossible de retrouver le lien ou son auteur")));
                simplediscordbot_1.Bot.log.error(`REQUEST LINK : demande illisible (customId : ${interaction.customId}, message : ${interaction.message.id})`);
                return;
            }
            if (confirmation) {
                // Cas typique : vocal temporaire supprimé entre la demande et la validation. Les boutons
                // sont conservés pour que la modération puisse encore refuser (et prévenir l'auteur).
                if (!(yield this.channelExists(request.channelId))) {
                    yield interaction.followUp(this.ephemeral(simplediscordbot_1.ComponentManager.error(`Le salon <#${request.channelId}> a été supprimé : le lien ne peut plus y être publié.\n` +
                        "Refusez la demande pour prévenir l'auteur.")));
                    return;
                }
                const posted = yield this.postLink(request);
                if (!posted) {
                    yield interaction.followUp(this.ephemeral(simplediscordbot_1.ComponentManager.error("Échec de l'envoi du lien dans le salon")));
                    return;
                }
                yield this.notifyUser(request, posted.url);
            }
            else {
                yield this.notifyUser(request, null);
            }
            // Retire les boutons pour empêcher un second traitement de la même demande.
            yield interaction.editReply({ components: [this.createModoMessage(request, { confirmed: confirmation, modId: interaction.user.id })] });
        });
    }
    /**
     * Prévient l'auteur par MP de la décision. `postedUrl` : lien du message publié, `null` si refusé.
     */
    static notifyUser(request, postedUrl) {
        return __awaiter(this, void 0, void 0, function* () {
            const content = postedUrl
                ? `La modération a validé votre demande d'envoi du lien <${request.link}>.\nIl a été publié ici : ${postedUrl}`
                : `La modération a refusé votre demande d'envoi du lien : <${request.link}>`;
            const dm = yield simplediscordbot_1.Bot.message.sendDM(request.userId, content).catch(() => null);
            if (!dm) {
                simplediscordbot_1.Bot.log.warn(`REQUEST LINK : impossible de prévenir <@${request.userId}> ${postedUrl ? "de la validation" : "du refus"} (MP fermés ?)`);
            }
        });
    }
    /**
     * `false` uniquement si Discord confirme que le salon n'existe plus : une autre erreur (réseau,
     * permissions) ne doit pas faire annoncer à tort une suppression, `postLink()` la signalera.
     * (`GuildManager.channel.any.find` renvoie `null` pour n'importe quelle erreur, d'où le fetch direct.)
     */
    static channelExists(channelId) {
        return __awaiter(this, void 0, void 0, function* () {
            try {
                yield simplediscordbot_1.Bot.client.channels.fetch(channelId);
                return true;
            }
            catch (error) {
                return !(error instanceof discord_js_1.DiscordAPIError && error.code === discord_js_1.RESTJSONErrorCodes.UnknownChannel);
            }
        });
    }
    /**
     * Lien vers le dernier message du salon au moment du `/lien` (la réponse à la commande étant
     * éphémère, c'est le message qui la précède), ou vers le salon lui-même à défaut.
     * Seuls l'id et le salon servent : pas besoin de l'intent MESSAGE_CONTENT.
     */
    static findContextUrl(interaction) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            if (!interaction.guildId)
                return null;
            try {
                const last = (_b = (yield ((_a = interaction.channel) === null || _a === void 0 ? void 0 : _a.messages.fetch({ limit: 1 })))) === null || _b === void 0 ? void 0 : _b.first();
                if (last) {
                    return this.messageUrl(interaction.guildId, interaction.channelId, last.id);
                }
            }
            catch (error) {
                simplediscordbot_1.Bot.log.warn(`REQUEST LINK : impossible de récupérer le contexte dans <#${interaction.channelId}> : ${error}`);
            }
            return `https://discord.com/channels/${interaction.guildId}/${interaction.channelId}`;
        });
    }
    static messageUrl(guildId, channelId, messageId) {
        return `https://discord.com/channels/${guildId !== null && guildId !== void 0 ? guildId : "@me"}/${channelId}/${messageId}`;
    }
    static relativeTime(timestamp) {
        return timestamp === null ? "dès maintenant" : `<t:${Math.ceil(timestamp / 1000)}:R>`;
    }
    /**
     * Un lien seul, en http(s) : `new URL` accepte aussi `javascript:`, `mailto:`… d'où le filtre sur
     * le protocole, et les espaces sont refusés pour ne pas laisser passer du texte après le lien.
     */
    static isValidLink(link) {
        if (/\s/.test(link))
            return false;
        try {
            const url = new URL(link);
            return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.includes(".");
        }
        catch (_a) {
            return false;
        }
    }
    /**
     * Réponse éphémère en Components V2.
     *
     * `Bot.interaction.send/followUp(…, container, true)` remplace les flags par le seul `Ephemeral` et
     * perd `IsComponentsV2` : Discord rejette alors le Container et l'utilisateur ne reçoit rien.
     */
    static ephemeral(container) {
        return {
            components: [container],
            flags: [discord_js_1.MessageFlags.IsComponentsV2, discord_js_1.MessageFlags.Ephemeral],
        };
    }
    /** Réponse en Components V2 à une interaction déjà différée en éphémère. */
    static deferredReply(container) {
        return {
            components: [container],
            flags: [discord_js_1.MessageFlags.IsComponentsV2],
        };
    }
    /**
     * Poste le lien dans le salon d'origine (texte, thread ou chat d'un vocal), par le bot lui-même :
     * l'auteur est mentionné, sans ping, dans le sous-texte.
     * Renvoie le message publié, `null` en cas d'échec.
     */
    static postLink(request) {
        return __awaiter(this, void 0, void 0, function* () {
            const commandName = (yield HandlersPath_1.Handlers.load(BotType_1.BotType.HDFR, "commands", "link")).name;
            // Bot.message.send ne jette pas : il journalise l'erreur et renvoie null.
            const message = yield simplediscordbot_1.Bot.message.send(request.channelId, {
                content: `${request.link}\n-# Lien proposé par <@${request.userId}> et validé par la modération. Vous aussi, proposez un lien avec la commande /${commandName}`,
                allowedMentions: { parse: [] },
            });
            if (!message) {
                simplediscordbot_1.Bot.log.error(`REQUEST LINK : envoi du lien dans <#${request.channelId}> impossible`);
            }
            return message;
        });
    }
    static parseRequest(interaction) {
        var _a, _b, _c, _d, _e, _f;
        const [userId, channelId] = interaction.customId
            .replace(this.CONFIRM_PREFIX, "")
            .replace(this.CANCEL_PREFIX, "")
            .split(":");
        const components = interaction.message.components;
        // `⚠️ ||<lien>||` : le lien est entre les deux marqueurs de spoiler.
        const link = (_b = (_a = this.findTextDisplay(components, this.LINK_COMPONENT_ID)) === null || _a === void 0 ? void 0 : _a.match(/\|\|(.+)\|\|$/)) === null || _b === void 0 ? void 0 : _b[1];
        const reason = (_c = this.findTextDisplay(components, this.REASON_COMPONENT_ID)) === null || _c === void 0 ? void 0 : _c.slice(this.REASON_PREFIX.length);
        // `🅰️ <@id> / <pseudo>` : le pseudo est après le dernier séparateur.
        const username = (_e = (_d = this.findTextDisplay(components, this.AUTHOR_COMPONENT_ID)) === null || _d === void 0 ? void 0 : _d.match(/ \/ (.*)$/)) === null || _e === void 0 ? void 0 : _e[1];
        // Absent des demandes postées avant l'ajout du contexte.
        const contextUrl = ((_f = this.findTextDisplay(components, this.CONTEXT_COMPONENT_ID)) === null || _f === void 0 ? void 0 : _f.slice(this.CONTEXT_PREFIX.length)) || null;
        if (!userId || !channelId || !link) {
            return null;
        }
        return { userId, channelId, link, username: username !== null && username !== void 0 ? username : userId, reason: reason !== null && reason !== void 0 ? reason : "", contextUrl };
    }
    /**
     * Cherche récursivement (Container, Section) le TextDisplay portant l'id de composant donné.
     */
    static findTextDisplay(components, id) {
        for (const component of components) {
            if (component instanceof discord_js_1.TextDisplayComponent && component.id === id) {
                return component.content;
            }
            if (component instanceof discord_js_1.ContainerComponent || component instanceof discord_js_1.SectionComponent) {
                const found = this.findTextDisplay(component.components, id);
                if (found !== null)
                    return found;
            }
        }
        return null;
    }
    /** `limiter` à `null` : demandeur exempté du quota. */
    static createUserMessage(limiter, userId) {
        var _a;
        const remaining = (_a = limiter === null || limiter === void 0 ? void 0 : limiter.remaining(userId)) !== null && _a !== void 0 ? _a : null;
        return simplediscordbot_1.ComponentManager.simple("Demande envoyée, en attente de validation par la modération.\n" +
            "-# La modération étant bénévole, le délai de réponse peut varier.\n\n" +
            "⚠️ **Tout lien volontairement provocant, choquant ou envoyé dans le seul but de nuire au staff sera sanctionné.**\n\n" +
            (limiter
                ? `Demandes restantes : **${remaining}/${this.MAX_REQUESTS}** sur 24 h` +
                    (remaining === 0 ? ` — prochaine demande possible ${this.relativeTime(limiter.blockedUntil(userId))}` : "")
                : "Demandes restantes : **illimitées** (technicien)"), simplediscordbot_1.SimpleColor.minecraft);
    }
    /**
     * Message de modération. Sans `decision`, affiche les boutons ; avec, affiche qui a tranché.
     */
    static createModoMessage(request, decision) {
        const container = simplediscordbot_1.ComponentManager.create({
            color: decision ? (decision.confirmed ? simplediscordbot_1.SimpleColor.green : simplediscordbot_1.SimpleColor.gray) : simplediscordbot_1.SimpleColor.red
        });
        const displayedLink = (0, discord_js_1.escapeMarkdown)(request.link.replace(/^https?:\/\//, ""));
        // Ping uniquement à la création : éditer le message ne notifie pas une seconde fois.
        if (!decision) {
            container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(`<@&${this.PING_ROLE}>`));
        }
        container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent("# Demande autorisation lien 🔗"), new discord_js_1.TextDisplayBuilder().setContent(`🆔 ${request.userId}`), new discord_js_1.TextDisplayBuilder().setId(this.AUTHOR_COMPONENT_ID).setContent(`${this.AUTHOR_PREFIX}<@${request.userId}> / ${request.username}`), new discord_js_1.TextDisplayBuilder().setContent(`🅱️ ${displayedLink}`), new discord_js_1.TextDisplayBuilder().setId(this.LINK_COMPONENT_ID).setContent(`${this.LINK_PREFIX}||${request.link}||`), new discord_js_1.TextDisplayBuilder().setId(this.REASON_COMPONENT_ID).setContent(`${this.REASON_PREFIX}${request.reason || "-"}`));
        if (request.contextUrl) {
            container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setId(this.CONTEXT_COMPONENT_ID).setContent(`${this.CONTEXT_PREFIX}${request.contextUrl}`));
        }
        container.addSeparatorComponents(new discord_js_1.SeparatorBuilder());
        if (decision) {
            container.addTextDisplayComponents(new discord_js_1.TextDisplayBuilder().setContent(decision.confirmed ? `✅ Validé par <@${decision.modId}>` : `❌ Refusé par <@${decision.modId}>`));
            return container;
        }
        simplediscordbot_1.ComponentManager.fields(container, [
            { button: [
                    simplediscordbot_1.ButtonManager.confirm(`${this.CONFIRM_PREFIX}${request.userId}:${request.channelId}`),
                    simplediscordbot_1.ButtonManager.cancel(`${this.CANCEL_PREFIX}${request.userId}:${request.channelId}`),
                ] }
        ]);
        return container;
    }
}
exports.RequestLink = RequestLink;
RequestLink.static_name = "Request Link";
RequestLink.BUTTON_PREFIX = "requestLink:";
RequestLink.CONFIRM_PREFIX = `${RequestLink.BUTTON_PREFIX}confirm:`;
RequestLink.CANCEL_PREFIX = `${RequestLink.BUTTON_PREFIX}cancel:`;
RequestLink.MAX_REQUESTS = 3;
RequestLink.WINDOW_MS = simplediscordbot_1.Time.hour.HOUR_24.toMilliseconds();
RequestLink.PURGE_INTERVAL_MS = simplediscordbot_1.Time.hour.HOUR_01.toMilliseconds();
// Ids de composants Components V2 : arbitraires, mais doivent rester stables pour relire les
// demandes déjà postées.
RequestLink.LINK_COMPONENT_ID = 1001;
RequestLink.REASON_COMPONENT_ID = 1002;
RequestLink.AUTHOR_COMPONENT_ID = 1003;
RequestLink.CONTEXT_COMPONENT_ID = 1004;
// Préfixes des lignes relues au clic : les modifier rend illisibles les demandes en attente.
RequestLink.AUTHOR_PREFIX = "🅰️ ";
RequestLink.LINK_PREFIX = "⚠️ ";
RequestLink.REASON_PREFIX = "❓ ";
RequestLink.CONTEXT_PREFIX = "📍 Contexte (approximatif) : ";
