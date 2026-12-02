"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.UserManager = void 0;
const constantes_1 = require("../../hdfr/src/constantes");
const HDFRRoleManager_1 = require("../../hdfr/src/utils/Manager/HDFRRoleManager");
class UserManager {
    /**
     * Vérifie si le pseudo d'un membre contient un caractère prioritaire.
     * @param member - Le membre à vérifier.
     * @returns `true` si le pseudo contient un caractère prioritaire, sinon `false`.
     */
    static nicknameContainsPriorityChar(member) {
        const currentNickname = member.nickname || member.user.globalName || member.user.username || '';
        const currentNicknameMatch = currentNickname.match(constantes_1.regexRole);
        // Si le pseudo contient un caractère prioritaire
        if (currentNicknameMatch && (HDFRRoleManager_1.HDFRRoleManager.isUnbanTag(currentNicknameMatch[1]) || HDFRRoleManager_1.HDFRRoleManager.isPriorityEmoji(currentNicknameMatch[1]))) {
            return true;
        }
        return false;
    }
}
exports.UserManager = UserManager;
