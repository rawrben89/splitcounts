'use strict';
// Server-side translation. Messages are English templates with {placeholders}; the English text is the key.
// Values can be plain text, or money as { m: minor units, c: currency code } (formatted for the language).
// The special value {_parts} joins several messages with commas.

const { fmtMoney } = require('./money');

const LANGS = ['en', 'fr'];

const FR = {
  // errors
  '"{name}" is already in this group': '« {name} » fait déjà partie de ce groupe',
  'A group can have at most 100 members': 'Un groupe peut compter au plus 100 membres',
  'A member cannot be paired with themselves': 'Un membre ne peut pas former un couple avec lui-même',
  'Administrator access is required': 'Un accès administrateur est requis',
  'Administrator accounts cannot be changed here': 'Les comptes administrateurs ne peuvent pas être modifiés ici',
  'Amount is too large': 'Le montant est trop élevé',
  'Amount must be greater than zero': 'Le montant doit être supérieur à zéro',
  'An account with this email address already exists': 'Un compte existe déjà avec cette adresse courriel',
  'An account with this email address already exists. Please log in.': 'Un compte existe déjà avec cette adresse courriel. Veuillez vous connecter.',
  'Another account already uses this email address': 'Un autre compte utilise déjà cette adresse courriel',
  'Backup not found': 'Sauvegarde introuvable',
  'Changing your own email would remove your administrator access': 'Changer votre propre adresse courriel vous retirerait l’accès administrateur',
  'Comments are limited to 1000 characters': 'Les commentaires sont limités à 1000 caractères',
  'Converted amount is zero': 'Le montant converti est nul',
  'Cross-site requests are not allowed': 'Les requêtes provenant d’un autre site ne sont pas permises',
  'Current password is incorrect': 'Le mot de passe actuel est incorrect',
  'Enter a tax rate between 0 and 30%': 'Entrez un taux de taxe entre 0 et 30 %',
  'Enter a tip amount greater than zero': 'Entrez un pourboire supérieur à zéro',
  'Enter a tip between 0 and 100%': 'Entrez un pourboire entre 0 et 100 %',
  'Enter a valid date': 'Entrez une date valide',
  'Enter a valid email address': 'Entrez une adresse courriel valide',
  'Enter a valid exchange rate': 'Entrez un taux de change valide',
  'Group not found': 'Groupe introuvable',
  'Incorrect email or password': 'Courriel ou mot de passe incorrect',
  'Invalid JSON': 'Requête invalide',
  'Invalid group data': 'Données de groupe invalides',
  'Invalid percentage': 'Pourcentage invalide',
  'Invalid shares': 'Parts invalides',
  'Member not found': 'Membre introuvable',
  'Missing request header': 'En-tête de requête manquant',
  'New password must be at least 8 characters': 'Le nouveau mot de passe doit contenir au moins 8 caractères',
  'No photo was received': 'Aucune photo n’a été reçue',
  'Nothing to import': 'Rien à importer',
  'Only JPEG, PNG or WebP photos are supported': 'Seules les photos JPEG, PNG ou WebP sont acceptées',
  'Only the group owner can delete this group': 'Seul le propriétaire du groupe peut le supprimer',
  'Only the group owner can remove a member who has joined': 'Seul le propriétaire du groupe peut retirer un membre qui s’est joint',
  'Only the group owner can reset the invite link': 'Seul le propriétaire du groupe peut réinitialiser le lien d’invitation',
  'Password is too long': 'Le mot de passe est trop long',
  'Password must be at least 8 characters': 'Le mot de passe doit contenir au moins 8 caractères',
  'Percentages add up to {pct}%, not 100%': 'Les pourcentages totalisent {pct} %, pas 100 %',
  'Please log in to continue': 'Veuillez vous connecter pour continuer',
  'Reading the receipt took too long. Please try a clearer photo.': 'La lecture du reçu a pris trop de temps. Essayez une photo plus nette.',
  'Receipt not found': 'Reçu introuvable',
  'Receipt scanning is not available on this server': 'La lecture des reçus n’est pas offerte sur ce serveur',
  'Request too large': 'Requête trop volumineuse',
  'Select at least one member to split with': 'Choisissez au moins un membre avec qui partager',
  'Select who paid': 'Choisissez qui a payé',
  'Select who received the payment': 'Choisissez qui a reçu le paiement',
  "Sender and recipient can't be the same person": 'La personne qui paie et celle qui reçoit doivent être différentes',
  'Something went wrong. Please try again.': 'Un problème est survenu. Veuillez réessayer.',
  'Split amounts add up to {sum}, not {target}': 'Les montants totalisent {sum}, pas {target}',
  'Split amounts add up to {sum}, not {target} (before tax and tip)': 'Les montants totalisent {sum}, pas {target} (avant taxes et pourboire)',
  'Split amounts cannot be negative': 'Les montants ne peuvent pas être négatifs',
  'That member is no longer in the group': 'Ce membre ne fait plus partie du groupe',
  'That member is not in this group': 'Ce membre ne fait pas partie de ce groupe',
  "The group currency can't be changed once expenses exist. Use a different currency on individual expenses instead.": 'La devise du groupe ne peut plus être changée une fois des dépenses ajoutées. Utilisez plutôt une autre devise sur les dépenses concernées.',
  'The photo is too large (maximum 6 MB)': 'La photo est trop volumineuse (6 Mo au maximum)',
  'The requested resource was not found': 'La ressource demandée est introuvable',
  'The scanner is busy. Please try again in a moment.': 'Le lecteur est occupé. Réessayez dans un instant.',
  'The tip amount exceeds the allowed limit': 'Le pourboire dépasse la limite permise',
  'This account has been disabled. Please contact the administrator.': 'Ce compte a été désactivé. Veuillez communiquer avec l’administrateur.',
  'This comment no longer exists': 'Ce commentaire n’existe plus',
  'This entry has already been deleted': 'Cette entrée a déjà été supprimée',
  'This entry has been deleted': 'Cette entrée a été supprimée',
  'This entry no longer exists': 'Cette entrée n’existe plus',
  'This entry was deleted by someone else': 'Cette entrée a été supprimée par quelqu’un d’autre',
  'This group has reached the maximum number of entries': 'Ce groupe a atteint le nombre maximal d’entrées',
  'This group has reached the maximum number of receipts': 'Ce groupe a atteint le nombre maximal de reçus',
  'This group is full': 'Ce groupe est complet',
  'This invitation link is invalid or has been reset. Please request a new link.': 'Ce lien d’invitation est invalide ou a été réinitialisé. Demandez un nouveau lien.',
  'Too many attempts. Please wait a few minutes and try again.': 'Trop de tentatives. Attendez quelques minutes, puis réessayez.',
  'Unknown tax region': 'Région de taxe inconnue',
  'Unknown tip type': 'Type de pourboire inconnu',
  'Unsupported currency': 'Devise non prise en charge',
  'Use “Leave group” to remove yourself': 'Utilisez « Quitter le groupe » pour vous retirer',
  'User not found': 'Utilisateur introuvable',
  'Write a comment first': 'Écrivez d’abord un commentaire',
  "You're not a member of this group": 'Vous ne faites pas partie de ce groupe',
  'You can only delete your own comments': 'Vous pouvez seulement supprimer vos propres commentaires',
  'You cannot do this to your own account': 'Vous ne pouvez pas faire ceci à votre propre compte',
  '{by} changed this entry while you were offline, so your change was not saved': '{by} a modifié cette entrée pendant que vous étiez hors ligne; votre modification n’a donc pas été enregistrée',
  '{field} is invalid': '{field} : valeur invalide',
  '{field} is required': '{field} : champ obligatoire',
  '{field} is too long (max {max})': '{field} : trop long ({max} caractères au maximum)',
  '{name} is already in a couple': '{name} fait déjà partie d’un couple',
  '{name} is already linked to another account': '{name} est déjà associé à un autre compte',
  '{name} is part of 1 expense. Remove them from it first.': '{name} fait partie d’une dépense. Retirez cette personne de la dépense d’abord.',
  '{name} is part of {n} expenses. Remove them from those first.': '{name} fait partie de {n} dépenses. Retirez cette personne de ces dépenses d’abord.',
  // field names used in the messages above
  Name: 'Nom', Email: 'Courriel', Title: 'Titre', 'Group name': 'Nom du groupe', 'Your name': 'Votre nom',
  Value: 'Valeur', Amount: 'Montant', Tip: 'Pourboire', 'Split amount': 'Montant de la part',

  // activity (the actor's name comes first: "Roben added …")
  Someone: 'Quelqu’un',
  'added {name}': 'a ajouté {name}',
  'added “{title}” ({amount})': 'a ajouté « {title} » ({amount})',
  'added “{title}” ({amount} received)': 'a ajouté « {title} » ({amount} reçus)',
  'edited “{title}” ({amount})': 'a modifié « {title} » ({amount})',
  'edited “{title}” ({amount} received)': 'a modifié « {title} » ({amount} reçus)',
  'deleted “{title}” ({amount})': 'a supprimé « {title} » ({amount})',
  'deleted “{title}” ({amount} received)': 'a supprimé « {title} » ({amount} reçus)',
  'recorded a payment: {from} paid {to} {amount}': 'a enregistré un paiement : {from} a payé {amount} à {to}',
  'edited a payment: {from} paid {to} {amount}': 'a modifié un paiement : {from} a payé {amount} à {to}',
  'deleted a payment: {from} paid {to} {amount}': 'a supprimé un paiement : {from} a payé {amount} à {to}',
  'attached a receipt to “{title}” ({amount})': 'a joint un reçu à « {title} » ({amount})',
  'replaced the receipt on “{title}” ({amount})': 'a remplacé le reçu de « {title} » ({amount})',
  'removed the receipt from “{title}” ({amount})': 'a retiré le reçu de « {title} » ({amount})',
  'commented on “{title}”: {text}': 'a commenté « {title} » : {text}',
  'created the group “{name}”': 'a créé le groupe « {name} »',
  'renamed the group to “{name}”': 'a renommé le groupe « {name} »',
  'changed the group icon to {emoji}': 'a changé l’icône du groupe pour {emoji}',
  'set the currency to {cur}': 'a choisi la devise {cur}',
  'left the group': 'a quitté le groupe',
  'joined the group': 's’est joint au groupe',
  'reset the invite link': 'a réinitialisé le lien d’invitation',
  'paired {a} and {b} as a couple': 'a réuni {a} et {b} en couple',
  'unpaired {a} and {b}': 'a séparé {a} et {b}',
  'unpaired {a} from their partner': 'a séparé {a} de son ou sa partenaire',
  'renamed {from} to {to}': 'a renommé {from} en {to}',
  'removed {name}': 'a retiré {name}',
  'imported this group from a saved copy': 'a importé ce groupe à partir d’une copie enregistrée',
};

const DICTS = { fr: FR };

function fmtVar(v, lang) {
  if (v && typeof v === 'object' && 'm' in v && 'c' in v) return fmtMoney(v.m, v.c, lang);
  return String(v ?? '');
}
function translate(lang, tpl, vars) {
  const dict = DICTS[lang];
  const s = (dict && dict[tpl]) || tpl;
  return s.replace(/\{(\w+)\}/g, (m, k) => {
    if (!vars || !(k in vars)) return m;
    if (k === '_parts') return vars._parts.map((p) => translate(lang, p.tpl, p.vars)).join(', ');
    if (k === 'field') return (dict && dict[vars.field]) || vars.field;
    return fmtVar(vars[k], lang);
  });
}
// Activity rows written before templates existed only have the English summary.
function translateActivity(lang, row) {
  if (!row.tpl) return row.summary;
  let vars = null;
  try { vars = row.vars ? JSON.parse(row.vars) : null; } catch {}
  return translate(lang, row.tpl, vars);
}
// The app sends X-Lang; otherwise the browser's preferred language decides.
function langOf(req) {
  const x = String(req.headers['x-lang'] || '').toLowerCase();
  if (LANGS.includes(x)) return x;
  const al = String(req.headers['accept-language'] || '').toLowerCase();
  const first = al.split(',')[0].trim().slice(0, 2);
  return LANGS.includes(first) ? first : 'en';
}

module.exports = { translate, translateActivity, langOf, FR, LANGS };
