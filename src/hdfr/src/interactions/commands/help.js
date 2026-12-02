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
exports.help = help;
const simplediscordbot_1 = require("@spatulox/simplediscordbot");
// Documents recopiés depuis ce dépôt vers celui de prod par copyl/copyw
const DOCUMENTS_URL = "https://github.com/Spatulox/helldivers-FR-bot/blob/master";
function help(interaction) {
    return __awaiter(this, void 0, void 0, function* () {
        const buttons = [
            simplediscordbot_1.ButtonManager.link({ label: "Politique de confidentialité", url: `${DOCUMENTS_URL}/PRIVACY_POLICY.md` }),
            simplediscordbot_1.ButtonManager.link({ label: "Conditions d'utilisation", url: `${DOCUMENTS_URL}/TERMS_OF_SERVICE.md` }),
        ];
        yield interaction.reply(Object.assign(Object.assign({}, simplediscordbot_1.ButtonManager.toInteraction(buttons, true)), { embeds: [simplediscordbot_1.EmbedManager.simple("Retrouvez ci-dessous la politique de confidentialité et les conditions d'utilisation du bot.")] }));
    });
}
