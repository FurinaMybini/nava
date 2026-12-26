const fetch = require('node-fetch');
const axios = require('axios');
const TelegramBot = require('node-telegram-bot-api');
const fs = require('fs');
const path = require('path');
const chalk = require('chalk');
const AdmZip = require('adm-zip');
const FormData = require('form-data');
require('dotenv').config();

const config = require('./settings.js');

// ========== EMOJI CONSTANTS ==========
const P = {
  brand: '', success: '', error: '', warn: '', info: '', bullet: '',
  arrow: '', star: '', fire: '', rocket: '', crown: '', bolt: '',
  spark: '', gear: '', back: '', home: '', refresh: '', close: '',
  key: '', user: '', users: '', group: '', file: '', phone: '',
  signal: '', search: '', chat: '', question: '', broadcast: '',
  tools: '', database: '', chart: '', gift: '', link: '', bell: '', shield: ''
};

// ========== PROMO FEATURE ==========
const BACKUP_DIR = path.join(__dirname, 'backup');
if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR);

const PROMO_FILE = path.join(__dirname, 'promo.json');

let promoData = (() => {
  try {
    if (fs.existsSync(PROMO_FILE)) return JSON.parse(fs.readFileSync(PROMO_FILE, 'utf8'));
    return { pesan: null, chatId: null, messageId: null, jeda: 3600, auto: false };
  } catch (e) {
    return { pesan: null, chatId: null, messageId: null, jeda: 3600, auto: false };
  }
})();

function savePromo() { fs.writeFileSync(PROMO_FILE, JSON.stringify(promoData, null, 2)); }

function isPromoOwner(msg) {
  if (!msg || !msg.from) return false;
  const id = String(msg.from.id);
  const ownerIds = (config.OWNER_IDS || []).map(String);
  return ownerIds.includes(id) || String(config.OWNER_ID) === id;
}

async function kirimPromosiKeGrup(grupId) {
  if (promoData.chatId && promoData.messageId) {
    await bot.forwardMessage(grupId, promoData.chatId, promoData.messageId);
  } else if (promoData.pesan) {
    await bot.sendMessage(grupId, promoData.pesan);
  } else {
    throw new Error('No promotion message set yet.');
  }
}

// ========== AUTO PROMO ==========
let autoPromoTimer = null;

function startAutoPromosi() {
  if (autoPromoTimer) clearInterval(autoPromoTimer);
  const jedaMs = promoData.jeda * 1000;
  autoPromoTimer = setInterval(async () => {
    const grupList = loadJSON(GROUPS_FILE, []);
    if (grupList.length === 0) return;
    if (!promoData.chatId && !promoData.pesan) return;
    console.log(`[AUTO-PROMO] Sending to ${grupList.length} groups...`);
    for (const gid of grupList) {
      try {
        await kirimPromosiKeGrup(gid);
        await new Promise(r => setTimeout(r, 1500));
      } catch (e) {
        console.log(`[AUTO-PROMO] Failed ${gid}: ${e.message}`);
      }
    }
  }, jedaMs);
  console.log(`[AUTO-PROMO] Active every ${promoData.jeda} seconds`);
}

function stopAutoPromosi() {
  if (autoPromoTimer) { clearInterval(autoPromoTimer); autoPromoTimer = null; console.log('[AUTO-PROMO] Stopped'); }
}

if (promoData.auto) startAutoPromosi();

// ========== BOLD UNICODE HELPER ==========
function boldText(str) {
  const map = {
    'A':'𝗔','B':'𝗕','C':'𝗖','D':'𝗗','E':'𝗘','F':'𝗙','G':'𝗚','H':'𝗛','I':'𝗜','J':'𝗝','K':'𝗞','L':'𝗟','M':'𝗠',
    'N':'𝗡','O':'𝗢','P':'𝗣','Q':'𝗤','R':'𝗥','S':'𝗦','T':'𝗧','U':'𝗨','V':'𝗩','W':'𝗪','X':'𝗫','Y':'𝗬','Z':'𝗭',
    'a':'𝗮','b':'𝗯','c':'𝗰','d':'𝗱','e':'𝗲','f':'𝗳','g':'𝗴','h':'𝗵','i':'𝗶','j':'𝗷','k':'𝗸','l':'𝗹','m':'𝗺',
    'n':'𝗻','o':'𝗼','p':'𝗽','q':'𝗾','r':'𝗿','s':'𝘀','t':'𝘁','u':'𝘂','v':'𝘃','w':'𝘄','x':'𝘅','y':'𝘆','z':'𝘇',
    '0':'𝟬','1':'𝟭','2':'𝟮','3':'𝟯','4':'𝟰','5':'𝟱','6':'𝟲','7':'𝟳','8':'𝟴','9':'𝟵'
  };
  return String(str).split('').map(ch => map[ch] || ch).join('');
}

// ========== CLEAN MESSAGE BODY ==========
function cleanMsgBody(text) {
  return String(text).replace(/  +/g, ' ').replace(/^ +/gm, '').replace(/ +$/gm, '');
}

// ========== STYLE BUTTON ==========
function styleButton(text) {
  const clean = String(text)
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier_Base}\uFE0F\u200D\u20E3]/gu, '')
    .replace(/\s+/g, ' ').trim();
  return boldText(clean);
}

function sensorPhone(phone) {
  let clean = phone.replace(/\D/g, '');
  if (clean.length <= 8) return '+' + clean;
  let prefix = clean.slice(0, 5);
  let suffix = clean.slice(-4);
  return '+' + prefix + 'NAVADEV' + suffix;
}

function normalizeButtonText(t) {
  if (!t) return '';
  return String(t)
    .replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier_Base}]/gu, '')
    .replace(/[\uFE0F\u200D\u20E3]/g, '')
    .replace(/\s+/g, ' ').trim().toUpperCase();
}

// ========== ALL COUNTRIES (WITH FLAGS) ==========
const ALL_COUNTRIES = {
  'AF': { name: 'Afghanistan', code: '93', flag: '🇦🇫' }, 'AL': { name: 'Albania', code: '355', flag: '🇦🇱' },
  'DZ': { name: 'Algeria', code: '213', flag: '🇩🇿' }, 'AS': { name: 'American Samoa', code: '1684', flag: '🇦🇸' },
  'AD': { name: 'Andorra', code: '376', flag: '🇦🇩' }, 'AO': { name: 'Angola', code: '244', flag: '🇦🇴' },
  'AI': { name: 'Anguilla', code: '1264', flag: '🇦🇮' }, 'AG': { name: 'Antigua and Barbuda', code: '1268', flag: '🇦🇬' },
  'AR': { name: 'Argentina', code: '54', flag: '🇦🇷' }, 'AM': { name: 'Armenia', code: '374', flag: '🇦🇲' },
  'AW': { name: 'Aruba', code: '297', flag: '🇦🇼' }, 'AU': { name: 'Australia', code: '61', flag: '🇦🇺' },
  'AT': { name: 'Austria', code: '43', flag: '🇦🇹' }, 'AZ': { name: 'Azerbaijan', code: '994', flag: '🇦🇿' },
  'BS': { name: 'Bahamas', code: '1242', flag: '🇧🇸' }, 'BH': { name: 'Bahrain', code: '973', flag: '🇧🇭' },
  'BD': { name: 'Bangladesh', code: '880', flag: '🇧🇩' }, 'BB': { name: 'Barbados', code: '1246', flag: '🇧🇧' },
  'BY': { name: 'Belarus', code: '375', flag: '🇧🇾' }, 'BE': { name: 'Belgium', code: '32', flag: '🇧🇪' },
  'BZ': { name: 'Belize', code: '501', flag: '🇧🇿' }, 'BJ': { name: 'Benin', code: '229', flag: '🇧🇯' },
  'BM': { name: 'Bermuda', code: '1441', flag: '🇧🇲' }, 'BT': { name: 'Bhutan', code: '975', flag: '🇧🇹' },
  'BO': { name: 'Bolivia', code: '591', flag: '🇧🇴' }, 'BA': { name: 'Bosnia and Herzegovina', code: '387', flag: '🇧🇦' },
  'BW': { name: 'Botswana', code: '267', flag: '🇧🇼' }, 'BR': { name: 'Brazil', code: '55', flag: '🇧🇷' },
  'IO': { name: 'British Indian Ocean Territory', code: '246', flag: '🇮🇴' }, 'BN': { name: 'Brunei', code: '673', flag: '🇧🇳' },
  'BG': { name: 'Bulgaria', code: '359', flag: '🇧🇬' }, 'BF': { name: 'Burkina Faso', code: '226', flag: '🇧🇫' },
  'BI': { name: 'Burundi', code: '257', flag: '🇧🇮' }, 'KH': { name: 'Cambodia', code: '855', flag: '🇰🇭' },
  'CM': { name: 'Cameroon', code: '237', flag: '🇨🇲' }, 'CA': { name: 'Canada', code: '1', flag: '🇨🇦' },
  'CV': { name: 'Cape Verde', code: '238', flag: '🇨🇻' }, 'KY': { name: 'Cayman Islands', code: '1345', flag: '🇰🇾' },
  'CF': { name: 'Central African Republic', code: '236', flag: '🇨🇫' }, 'TD': { name: 'Chad', code: '235', flag: '🇹🇩' },
  'CL': { name: 'Chile', code: '56', flag: '🇨🇱' }, 'CN': { name: 'China', code: '86', flag: '🇨🇳' },
  'CO': { name: 'Colombia', code: '57', flag: '🇨🇴' }, 'KM': { name: 'Comoros', code: '269', flag: '🇰🇲' },
  'CG': { name: 'Congo', code: '242', flag: '🇨🇬' }, 'CD': { name: 'Congo, Democratic Republic', code: '243', flag: '🇨🇩' },
  'CK': { name: 'Cook Islands', code: '682', flag: '🇨🇰' }, 'CR': { name: 'Costa Rica', code: '506', flag: '🇨🇷' },
  'CI': { name: 'Ivory Coast', code: '225', flag: '🇨🇮' }, 'HR': { name: 'Croatia', code: '385', flag: '🇭🇷' },
  'CU': { name: 'Cuba', code: '53', flag: '🇨🇺' }, 'CY': { name: 'Cyprus', code: '357', flag: '🇨🇾' },
  'CZ': { name: 'Czech Republic', code: '420', flag: '🇨🇿' }, 'DK': { name: 'Denmark', code: '45', flag: '🇩🇰' },
  'DJ': { name: 'Djibouti', code: '253', flag: '🇩🇯' }, 'DM': { name: 'Dominica', code: '1767', flag: '🇩🇲' },
  'DO': { name: 'Dominican Republic', code: '1', flag: '🇩🇴' }, 'EC': { name: 'Ecuador', code: '593', flag: '🇪🇨' },
  'EG': { name: 'Egypt', code: '20', flag: '🇪🇬' }, 'SV': { name: 'El Salvador', code: '503', flag: '🇸🇻' },
  'GQ': { name: 'Equatorial Guinea', code: '240', flag: '🇬🇶' }, 'ER': { name: 'Eritrea', code: '291', flag: '🇪🇷' },
  'EE': { name: 'Estonia', code: '372', flag: '🇪🇪' }, 'ET': { name: 'Ethiopia', code: '251', flag: '🇪🇹' },
  'FK': { name: 'Falkland Islands', code: '500', flag: '🇫🇰' }, 'FO': { name: 'Faroe Islands', code: '298', flag: '🇫🇴' },
  'FJ': { name: 'Fiji', code: '679', flag: '🇫🇯' }, 'FI': { name: 'Finland', code: '358', flag: '🇫🇮' },
  'FR': { name: 'France', code: '33', flag: '🇫🇷' }, 'GF': { name: 'French Guiana', code: '594', flag: '🇬🇫' },
  'PF': { name: 'French Polynesia', code: '689', flag: '🇵🇫' }, 'GA': { name: 'Gabon', code: '241', flag: '🇬🇦' },
  'GM': { name: 'Gambia', code: '220', flag: '🇬🇲' }, 'GE': { name: 'Georgia', code: '995', flag: '🇬🇪' },
  'DE': { name: 'Germany', code: '49', flag: '🇩🇪' }, 'GH': { name: 'Ghana', code: '233', flag: '🇬🇭' },
  'GI': { name: 'Gibraltar', code: '350', flag: '🇬🇮' }, 'GR': { name: 'Greece', code: '30', flag: '🇬🇷' },
  'GL': { name: 'Greenland', code: '299', flag: '🇬🇱' }, 'GD': { name: 'Grenada', code: '1473', flag: '🇬🇩' },
  'GP': { name: 'Guadeloupe', code: '590', flag: '🇬🇵' }, 'GU': { name: 'Guam', code: '1671', flag: '🇬🇺' },
  'GT': { name: 'Guatemala', code: '502', flag: '🇬🇹' }, 'GN': { name: 'Guinea', code: '224', flag: '🇬🇳' },
  'GW': { name: 'Guinea-Bissau', code: '245', flag: '🇬🇼' }, 'GY': { name: 'Guyana', code: '592', flag: '🇬🇾' },
  'HT': { name: 'Haiti', code: '509', flag: '🇭🇹' }, 'HN': { name: 'Honduras', code: '504', flag: '🇭🇳' },
  'HK': { name: 'Hong Kong', code: '852', flag: '🇭🇰' }, 'HU': { name: 'Hungary', code: '36', flag: '🇭🇺' },
  'IS': { name: 'Iceland', code: '354', flag: '🇮🇸' }, 'IN': { name: 'India', code: '91', flag: '🇮🇳' },
  'ID': { name: 'Indonesia', code: '62', flag: '🇮🇩' }, 'IR': { name: 'Iran', code: '98', flag: '🇮🇷' },
  'IQ': { name: 'Iraq', code: '964', flag: '🇮🇶' }, 'IE': { name: 'Ireland', code: '353', flag: '🇮🇪' },
  'IL': { name: 'Israel', code: '972', flag: '🇮🇱' }, 'IT': { name: 'Italy', code: '39', flag: '🇮🇹' },
  'JM': { name: 'Jamaica', code: '1876', flag: '🇯🇲' }, 'JP': { name: 'Japan', code: '81', flag: '🇯🇵' },
  'JO': { name: 'Jordan', code: '962', flag: '🇯🇴' }, 'KZ': { name: 'Kazakhstan', code: '7', flag: '🇰🇿' },
  'KE': { name: 'Kenya', code: '254', flag: '🇰🇪' }, 'KI': { name: 'Kiribati', code: '686', flag: '🇰🇮' },
  'KP': { name: 'North Korea', code: '850', flag: '🇰🇵' }, 'KR': { name: 'South Korea', code: '82', flag: '🇰🇷' },
  'KW': { name: 'Kuwait', code: '965', flag: '🇰🇼' }, 'KG': { name: 'Kyrgyzstan', code: '996', flag: '🇰🇬' },
  'LA': { name: 'Laos', code: '856', flag: '🇱🇦' }, 'LV': { name: 'Latvia', code: '371', flag: '🇱🇻' },
  'LB': { name: 'Lebanon', code: '961', flag: '🇱🇧' }, 'LS': { name: 'Lesotho', code: '266', flag: '🇱🇸' },
  'LR': { name: 'Liberia', code: '231', flag: '🇱🇷' }, 'LY': { name: 'Libya', code: '218', flag: '🇱🇾' },
  'LI': { name: 'Liechtenstein', code: '423', flag: '🇱🇮' }, 'LT': { name: 'Lithuania', code: '370', flag: '🇱🇹' },
  'LU': { name: 'Luxembourg', code: '352', flag: '🇱🇺' }, 'MO': { name: 'Macau', code: '853', flag: '🇲🇴' },
  'MK': { name: 'North Macedonia', code: '389', flag: '🇲🇰' }, 'MG': { name: 'Madagascar', code: '261', flag: '🇲🇬' },
  'MW': { name: 'Malawi', code: '265', flag: '🇲🇼' }, 'MY': { name: 'Malaysia', code: '60', flag: '🇲🇾' },
  'MV': { name: 'Maldives', code: '960', flag: '🇲🇻' }, 'ML': { name: 'Mali', code: '223', flag: '🇲🇱' },
  'MT': { name: 'Malta', code: '356', flag: '🇲🇹' }, 'MH': { name: 'Marshall Islands', code: '692', flag: '🇲🇭' },
  'MQ': { name: 'Martinique', code: '596', flag: '🇲🇶' }, 'MR': { name: 'Mauritania', code: '222', flag: '🇲🇷' },
  'MU': { name: 'Mauritius', code: '230', flag: '🇲🇺' }, 'YT': { name: 'Mayotte', code: '262', flag: '🇾🇹' },
  'MX': { name: 'Mexico', code: '52', flag: '🇲🇽' }, 'FM': { name: 'Micronesia', code: '691', flag: '🇫🇲' },
  'MD': { name: 'Moldova', code: '373', flag: '🇲🇩' }, 'MC': { name: 'Monaco', code: '377', flag: '🇲🇨' },
  'MN': { name: 'Mongolia', code: '976', flag: '🇲🇳' }, 'ME': { name: 'Montenegro', code: '382', flag: '🇲🇪' },
  'MS': { name: 'Montserrat', code: '1664', flag: '🇲🇸' }, 'MA': { name: 'Morocco', code: '212', flag: '🇲🇦' },
  'MZ': { name: 'Mozambique', code: '258', flag: '🇲🇿' }, 'MM': { name: 'Myanmar', code: '95', flag: '🇲🇲' },
  'NA': { name: 'Namibia', code: '264', flag: '🇳🇦' }, 'NR': { name: 'Nauru', code: '674', flag: '🇳🇷' },
  'NP': { name: 'Nepal', code: '977', flag: '🇳🇵' }, 'NL': { name: 'Netherlands', code: '31', flag: '🇳🇱' },
  'NC': { name: 'New Caledonia', code: '687', flag: '🇳🇨' }, 'NZ': { name: 'New Zealand', code: '64', flag: '🇳🇿' },
  'NI': { name: 'Nicaragua', code: '505', flag: '🇳🇮' }, 'NE': { name: 'Niger', code: '227', flag: '🇳🇪' },
  'NG': { name: 'Nigeria', code: '234', flag: '🇳🇬' }, 'NU': { name: 'Niue', code: '683', flag: '🇳🇺' },
  'NF': { name: 'Norfolk Island', code: '672', flag: '🇳🇫' }, 'MP': { name: 'Northern Mariana Islands', code: '1670', flag: '🇲🇵' },
  'NO': { name: 'Norway', code: '47', flag: '🇳🇴' }, 'OM': { name: 'Oman', code: '968', flag: '🇴🇲' },
  'PK': { name: 'Pakistan', code: '92', flag: '🇵🇰' }, 'PW': { name: 'Palau', code: '680', flag: '🇵🇼' },
  'PS': { name: 'Palestine', code: '970', flag: '🇵🇸' }, 'PA': { name: 'Panama', code: '507', flag: '🇵🇦' },
  'PG': { name: 'Papua New Guinea', code: '675', flag: '🇵🇬' }, 'PY': { name: 'Paraguay', code: '595', flag: '🇵🇾' },
  'PE': { name: 'Peru', code: '51', flag: '🇵🇪' }, 'PH': { name: 'Philippines', code: '63', flag: '🇵🇭' },
  'PL': { name: 'Poland', code: '48', flag: '🇵🇱' }, 'PT': { name: 'Portugal', code: '351', flag: '🇵🇹' },
  'PR': { name: 'Puerto Rico', code: '1', flag: '🇵🇷' }, 'QA': { name: 'Qatar', code: '974', flag: '🇶🇦' },
  'RE': { name: 'Reunion', code: '262', flag: '🇷🇪' }, 'RO': { name: 'Romania', code: '40', flag: '🇷🇴' },
  'RU': { name: 'Russia', code: '7', flag: '🇷🇺' }, 'RW': { name: 'Rwanda', code: '250', flag: '🇷🇼' },
  'WS': { name: 'Samoa', code: '685', flag: '🇼🇸' }, 'SM': { name: 'San Marino', code: '378', flag: '🇸🇲' },
  'ST': { name: 'Sao Tome and Principe', code: '239', flag: '🇸🇹' }, 'SA': { name: 'Saudi Arabia', code: '966', flag: '🇸🇦' },
  'SN': { name: 'Senegal', code: '221', flag: '🇸🇳' }, 'RS': { name: 'Serbia', code: '381', flag: '🇷🇸' },
  'SC': { name: 'Seychelles', code: '248', flag: '🇸🇨' }, 'SL': { name: 'Sierra Leone', code: '232', flag: '🇸🇱' },
  'SG': { name: 'Singapore', code: '65', flag: '🇸🇬' }, 'SK': { name: 'Slovakia', code: '421', flag: '🇸🇰' },
  'SI': { name: 'Slovenia', code: '386', flag: '🇸🇮' }, 'SB': { name: 'Solomon Islands', code: '677', flag: '🇸🇧' },
  'SO': { name: 'Somalia', code: '252', flag: '🇸🇴' }, 'ZA': { name: 'South Africa', code: '27', flag: '🇿🇦' },
  'ES': { name: 'Spain', code: '34', flag: '🇪🇸' }, 'LK': { name: 'Sri Lanka', code: '94', flag: '🇱🇰' },
  'SD': { name: 'Sudan', code: '249', flag: '🇸🇩' }, 'SR': { name: 'Suriname', code: '597', flag: '🇸🇷' },
  'SZ': { name: 'Eswatini', code: '268', flag: '🇸🇿' }, 'SE': { name: 'Sweden', code: '46', flag: '🇸🇪' },
  'CH': { name: 'Switzerland', code: '41', flag: '🇨🇭' }, 'SY': { name: 'Syria', code: '963', flag: '🇸🇾' },
  'TW': { name: 'Taiwan', code: '886', flag: '🇹🇼' }, 'TJ': { name: 'Tajikistan', code: '992', flag: '🇹🇯' },
  'TZ': { name: 'Tanzania', code: '255', flag: '🇹🇿' }, 'TH': { name: 'Thailand', code: '66', flag: '🇹🇭' },
  'TL': { name: 'Timor-Leste', code: '670', flag: '🇹🇱' }, 'TG': { name: 'Togo', code: '228', flag: '🇹🇬' },
  'TO': { name: 'Tonga', code: '676', flag: '🇹🇴' }, 'TT': { name: 'Trinidad and Tobago', code: '1868', flag: '🇹🇹' },
  'TN': { name: 'Tunisia', code: '216', flag: '🇹🇳' }, 'TR': { name: 'Turkey', code: '90', flag: '🇹🇷' },
  'TM': { name: 'Turkmenistan', code: '993', flag: '🇹🇲' }, 'TC': { name: 'Turks and Caicos Islands', code: '1649', flag: '🇹🇨' },
  'TV': { name: 'Tuvalu', code: '688', flag: '🇹🇻' }, 'UG': { name: 'Uganda', code: '256', flag: '🇺🇬' },
  'UA': { name: 'Ukraine', code: '380', flag: '🇺🇦' }, 'AE': { name: 'United Arab Emirates', code: '971', flag: '🇦🇪' },
  'GB': { name: 'United Kingdom', code: '44', flag: '🇬🇧' }, 'US': { name: 'United States', code: '1', flag: '🇺🇸' },
  'UY': { name: 'Uruguay', code: '598', flag: '🇺🇾' }, 'UZ': { name: 'Uzbekistan', code: '998', flag: '🇺🇿' },
  'VU': { name: 'Vanuatu', code: '678', flag: '🇻🇺' }, 'VA': { name: 'Vatican City', code: '39', flag: '🇻🇦' },
  'VE': { name: 'Venezuela', code: '58', flag: '🇻🇪' }, 'VN': { name: 'Vietnam', code: '84', flag: '🇻🇳' },
  'WF': { name: 'Wallis and Futuna', code: '681', flag: '🇼🇫' }, 'YE': { name: 'Yemen', code: '967', flag: '🇾🇪' },
  'ZM': { name: 'Zambia', code: '260', flag: '🇿🇲' }, 'ZW': { name: 'Zimbabwe', code: '263', flag: '🇿🇼' }
};

// ========== DATABASE PATHS ==========
const USERS_FILE = path.join(__dirname, 'users.json');
const GROUPS_FILE = path.join(__dirname, 'grup.json');
const FILES_DIR = config.FILES_DIR || './files';
const SETTINGS_FILE = path.join(__dirname, 'settings.js');
const LOCK_FILE = path.join(__dirname, 'locked_numbers.json');

if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true });

function loadJSON(file, def) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
    return def;
  } catch (e) { return def; }
}
function saveJSON(file, data) { fs.writeFileSync(file, JSON.stringify(data, null, 2)); }

let users = loadJSON(USERS_FILE, {});
let groups = loadJSON(GROUPS_FILE, []);
let userLocks = loadJSON(LOCK_FILE, {});

let otpData = {};
const privateUsers = new Set();

function isOwner(id) {
  const ownerIds = (config.OWNER_IDS || []).map(String);
  if (ownerIds.includes(String(id))) return true;
  if (String(config.OWNER_ID) === String(id)) return true;
  return false;
}

function saveLocks() { saveJSON(LOCK_FILE, userLocks); }

function getCountryByPhone(phone) {
  let cleanPhone = phone.replace(/\D/g, '');
  let sortedCodes = Object.keys(ALL_COUNTRIES).sort((a, b) => ALL_COUNTRIES[b].code.length - ALL_COUNTRIES[a].code.length);
  for (let c of sortedCodes) {
    let code = ALL_COUNTRIES[c].code;
    if (cleanPhone.startsWith(code)) {
      if (code === '7') return { code: 'RU', name: 'Russia', codeNum: '7', flag: '🇷🇺' };
      return { code: c, name: ALL_COUNTRIES[c].name, codeNum: code, flag: ALL_COUNTRIES[c].flag || '🏳️' };
    }
  }
  return { code: 'ID', name: 'Indonesia', codeNum: '62', flag: '🇮🇩' };
}

function getCountryFiles() {
  try {
    if (!fs.existsSync(FILES_DIR)) return [];
    return fs.readdirSync(FILES_DIR).filter(f => f.endsWith('.txt')).map(f => path.basename(f, '.txt'));
  } catch (e) { return []; }
}

function findCountryFilePath(nameInput) {
  try {
    if (!fs.existsSync(FILES_DIR)) return null;
    let files = fs.readdirSync(FILES_DIR).filter(f => f.endsWith('.txt'));
    let target = nameInput.trim().toLowerCase();
    let found = files.find(f => path.basename(f, '.txt').toLowerCase() === target);
    if (found) return path.join(FILES_DIR, found);
    return path.join(FILES_DIR, nameInput.trim() + '.txt');
  } catch (e) {
    return path.join(FILES_DIR, nameInput.trim() + '.txt');
  }
}

function getNumbers(country) {
  let file = findCountryFilePath(country);
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').map(n => n.trim()).filter(n => n);
}

function getLockedByOthers(currentUserId) {
  let set = new Set();
  for (let uid in userLocks) {
    if (String(uid) === String(currentUserId)) continue;
    let nums = userLocks[uid].numbers || [];
    nums.forEach(n => set.add(n.replace(/\D/g, '')));
  }
  return set;
}

function getAvailableNumbers(country, currentUserId) {
  let all = getNumbers(country);
  let lockedByOthers = getLockedByOthers(currentUserId);
  return all.filter(n => !lockedByOthers.has(n.replace(/\D/g, '')));
}

function setUserLock(userId, country, numbers) {
  userLocks[String(userId)] = {
    numbers: numbers.map(n => n.replace(/\D/g, '')),
    country: country,
    time: Date.now()
  };
  saveLocks();
}

function getUserLock(userId) { return userLocks[String(userId)] || null; }
function clearUserLock(userId) { delete userLocks[String(userId)]; saveLocks(); }

function getTotalNumbers() {
  let total = 0;
  for (let f of getCountryFiles()) total += getNumbers(f).length;
  return total;
}

function clearAllModes(userId) {
  if (global.chatAdminStates) delete global.chatAdminStates[userId];
  if (global.settingsState) delete global.settingsState[userId];
  if (global.addFileState) delete global.addFileState[userId];
  if (global.ownerReplyStates) delete global.ownerReplyStates[userId];
  if (broadcastState) delete broadcastState[userId];
}

// ========== FORCE JOIN ==========
function getRequiredChats() {
  const chats = [];
  const c1 = config.CHANNEL_1;
  const c2 = config.CHANNEL_2;
  if (c1) {
    const uname = String(c1).replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '').trim();
    if (uname) chats.push({ username: uname, name: 'CHANNEL 1' });
  }
  if (c2) {
    const uname = String(c2).replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '').trim();
    if (uname) chats.push({ username: uname, name: 'CHANNEL 2' });
  }
  return chats;
}

async function checkSubscription(botInstance, userId) {
  if (isOwner(userId)) return true;
  const requiredChats = getRequiredChats();
  if (requiredChats.length === 0) return true;
  for (let chat of requiredChats) {
    try {
      let chatId = '@' + chat.username;
      const member = await botInstance.getChatMember(chatId, userId);
      if (['left', 'kicked'].includes(member.status)) return false;
    } catch (e) {
      console.log(`[FORCE-JOIN] Failed check ${chat.username}: ${e.message}`);
      continue;
    }
  }
  return true;
}

function getForceJoinKeyboard() {
  let kb = [];
  const requiredChats = getRequiredChats();
  for (let chat of requiredChats) {
    let url = `https://t.me/${chat.username}`;
    kb.push([{ text: styleButton(`JOIN ${chat.name}`), url: url, style: 'primary' }]);
  }
  kb.push([{ text: styleButton('I HAVE JOINED'), callback_data: 'check_join', style: 'success' }]);
  return { inline_keyboard: kb };
}

// ========== LOG CHANNEL ==========
async function sendLogToChannel(text, extra = {}) {
  if (!config.LOG_CHANNEL_ID) return;
  try {
    await bot.sendMessage(config.LOG_CHANNEL_ID, cleanMsgBody(text), { parse_mode: 'HTML', ...extra });
  } catch (e) { console.error('Failed to send log:', e.message); }
}

// ========== BOT INSTANCES ==========
console.log('BOT STARTING...');
const bot = new TelegramBot(config.BOT_TOKEN, { polling: true });
const botOtp = new TelegramBot(config.BOT_TOKEN_OTP, { polling: true });

// ========== SEND WRAPPER ==========
async function sendMsg(chatId, text, extra = {}) {
  extra.parse_mode = 'HTML';
  text = cleanMsgBody(text);
  if (!extra.reply_markup && privateUsers.has(String(chatId))) {
    extra.reply_markup = getReplyKeyboard(String(chatId));
  }
  return bot.sendMessage(chatId, text, extra);
}

async function editMsg(chatId, messageId, text, extra = {}) {
  extra.parse_mode = 'HTML';
  text = cleanMsgBody(text);
  return bot.editMessageText(text, { chat_id: chatId, message_id: messageId, ...extra });
}

async function safeEditMsg(chatId, messageId, text, extra = {}) {
  try { return await editMsg(chatId, messageId, text, extra); }
  catch (e) {
    try { return await sendMsg(chatId, text, extra); } catch (err) {}
  }
}

// ========== REPLY KEYBOARD ==========
function getReplyKeyboard(userId) {
  const owner = isOwner(userId);
  const keyboard = [
    [{ text: 'STATS', style: 'primary' }, { text: 'GET NUMBER', style: 'primary' }],
    [{ text: 'GET FILE', style: 'primary' }, { text: 'LIVE TRAFFIC', style: 'primary' }],
    [{ text: 'CHAT ADMIN', style: 'primary' }, { text: 'HELP', style: 'primary' }],
    [{ text: 'COMMAND LIST', style: 'primary' }]
  ];
  if (owner) {
    keyboard.push([{ text: 'SETTINGS', style: 'success' }, { text: 'BROADCAST', style: 'success' }]);
    keyboard.push([{ text: 'TOOLS MENU', style: 'success' }, { text: 'OWNER DATABASE', style: 'success' }]);
  }
  return { keyboard, resize_keyboard: true, is_persistent: true, one_time_keyboard: false };
}

// ========== INLINE KEYBOARDS ==========
function getMainKeyboard(userId) {
  const owner = isOwner(userId);
  const rows = [
    [
      { text: styleButton('GET NUMBER'), callback_data: 'get_number', style: 'primary' },
      { text: styleButton('GET FILE'), callback_data: 'get_file_number', style: 'primary' }
    ],
    [
      { text: styleButton('LIVE TRAFFIC'), callback_data: 'traffic', style: 'primary' },
      { text: styleButton('CHAT ADMIN'), callback_data: 'chat_admin', style: 'primary' }
    ],
    [
      { text: styleButton('HELP MENU'), callback_data: 'help_menu', style: 'primary' },
      { text: styleButton('BUY SCRIPT OTP'), url: config.OWNER_LINK, style: 'success' }
    ]
  ];
  if (owner) {
    rows.push([
      { text: styleButton('TOOLS MENU'), callback_data: 'tools_menu', style: 'success' },
      { text: styleButton('OWNER DB'), callback_data: 'owner_database', style: 'success' }
    ]);
  }
  return { inline_keyboard: rows };
}

function backButton(target = 'back_main', label = 'BACK') {
  return { text: styleButton(label), callback_data: target, style: 'danger' };
}

function getToolsMenuKeyboard() {
  return {
    inline_keyboard: [
      [{ text: styleButton('BROADCAST'), callback_data: 'broadcast_menu', style: 'primary' }],
      [{ text: styleButton('TOTAL STATS'), callback_data: 'total_stats', style: 'primary' }],
      [{ text: styleButton('SETTINGS'), callback_data: 'settings_menu', style: 'primary' }],
      [backButton('back_main', 'MAIN MENU')]
    ]
  };
}

function getSettingsKeyboard() {
  return {
    inline_keyboard: [
      [
        { text: styleButton('BOT TOKEN'), callback_data: 'settings_bot_token', style: 'primary' },
        { text: styleButton('TOKEN OTP'), callback_data: 'settings_bot_token_otp', style: 'primary' }
      ],
      [
        { text: styleButton('ID OWNER'), callback_data: 'settings_owner_id', style: 'primary' },
        { text: styleButton('OWNER LINK'), callback_data: 'settings_owner_link', style: 'primary' }
      ],
      [
        { text: styleButton('API URL'), callback_data: 'settings_api_url', style: 'primary' },
        { text: styleButton('INTERVAL'), callback_data: 'settings_interval', style: 'primary' }
      ],
      [
        { text: styleButton('CHANNEL 1'), callback_data: 'settings_channel1', style: 'primary' },
        { text: styleButton('CHANNEL 2'), callback_data: 'settings_channel2', style: 'primary' }
      ],
      [{ text: styleButton('SUPPORT CHANNEL'), callback_data: 'settings_support', style: 'primary' }],
      [{ text: styleButton('LOG CHANNEL'), callback_data: 'settings_log', style: 'primary' }],
      [{ text: styleButton('OTP GROUP URL'), callback_data: 'settings_otp_url', style: 'primary' }],
      [{ text: styleButton('BOT USERNAME'), callback_data: 'settings_bot_username', style: 'primary' }],
      [{ text: styleButton('FILES DIR'), callback_data: 'settings_files_dir', style: 'primary' }],
      [backButton('back_tools', 'TOOLS MENU')]
    ]
  };
}

function getOwnerDatabaseKeyboard() {
  return {
    inline_keyboard: [
      [{ text: styleButton('ADD NEW FILE'), callback_data: 'add_new_file', style: 'success' }],
      [{ text: styleButton('DELETE FILE'), callback_data: 'delete_file_menu', style: 'danger' }],
      [{ text: styleButton('BACKUP DATABASE'), callback_data: 'backup_database', style: 'success' }],
      [backButton('back_tools', 'TOOLS MENU')]
    ]
  };
}

function getDeleteFileKeyboard() {
  let files = getCountryFiles();
  let kb = [];
  if (files.length === 0) {
    kb.push([{ text: styleButton('NO FILES AVAILABLE'), callback_data: 'owner_database', style: 'danger' }]);
  } else {
    files.forEach(f => {
      let nums = getNumbers(f);
      kb.push([{ text: styleButton(`${f} [${nums.length}]`), callback_data: 'delete_file_' + f, style: 'danger' }]);
    });
  }
  kb.push([backButton('back_owner_db', 'OWNER DB')]);
  return { inline_keyboard: kb };
}

function getNumberKeyboard() {
  let countries = getCountryFiles();
  let kb = []; let row = [];
  countries.forEach((c, i) => {
    let nums = getNumbers(c);
    row.push({ text: styleButton(`${c} [${nums.length}]`), callback_data: 'country_' + c, style: 'primary' });
    if (row.length === 2 || i === countries.length - 1) { kb.push(row); row = []; }
  });
  kb.push([backButton('back_main', 'MAIN MENU')]);
  return { inline_keyboard: kb };
}

function getFileNumberKeyboard() {
  let countries = getCountryFiles();
  let kb = []; let row = [];
  countries.forEach((c, i) => {
    let nums = getNumbers(c);
    row.push({ text: styleButton(`${c} [${nums.length}]`), callback_data: 'file_' + c, style: 'primary' });
    if (row.length === 2 || i === countries.length - 1) { kb.push(row); row = []; }
  });
  kb.push([backButton('back_main', 'MAIN MENU')]);
  return { inline_keyboard: kb };
}

// ========== COMMANDS ==========
const COMMANDS = {
  '/start': 'Main menu',
  '/help': 'Help & tutorial',
  '/bc': 'Broadcast (Owner)',
  '/batal': 'Cancel process',
  '/done': 'Finish process',
  '/mati': 'Stop bot (Owner)',
  '/settings': 'Bot settings (Owner)',
};

// ========== WELCOME MESSAGE ==========
function getStartMessage(username) {
  let totalUser = Object.keys(users).length;
  let totalGroup = groups.length;
  let totalFile = getCountryFiles().length;
  let totalNumber = getTotalNumbers();

  return `╭━━━〔 <b>NAVA PREMIUM BOT</b> 〕━━━╮
┃
┃ <b>WELCOME</b>
┃ <b>${String(username).toUpperCase()}</b>
┃
╰━━━━━━━━━━━━━━━━━━━━╯

╭─〔 <b>BOT STATISTICS</b> 〕─╮
│ <b>Total Users</b> ${P.arrow} <code>${totalUser}</code>
│ <b>Total Groups</b> ${P.arrow} <code>${totalGroup}</code>
│ <b>Total Files</b> ${P.arrow} <code>${totalFile}</code>
│ <b>Total Numbers</b> ${P.arrow} <code>${totalNumber}</code>
╰──────────────────────╯

<i>Use the keyboard buttons below to get started</i>`;
}

async function sendWelcomeMessage(chatId, userId, username) {
  privateUsers.add(userId);
  const sent = await bot.sendMessage(chatId, cleanMsgBody(getStartMessage(username)), {
    parse_mode: 'HTML',
    reply_markup: getReplyKeyboard(userId)
  });
  return sent;
}

// ========== BROADCAST ==========
let broadcastState = {};

async function broadcastMessage(chatId, fromUserId, msg) {
  const userIds = Object.keys(users);
  let success = 0, fail = 0;
  let blockedUsers = [];

  const startMsg = await bot.sendMessage(chatId, cleanMsgBody(`<b>BROADCAST STARTED</b>\n└ Target: <b>${userIds.length}</b> users`), { parse_mode: 'HTML' });
  let progressMsgId = startMsg.message_id;
  const delay = config.BROADCAST_DELAY || 50;
  const batch = config.BROADCAST_BATCH || 50;

  for (let i = 0; i < userIds.length; i++) {
    const uid = userIds[i];
    try {
      if (msg.text) await bot.sendMessage(uid, msg.text, { parse_mode: 'HTML', disable_web_page_preview: true });
      else if (msg.photo) await bot.sendPhoto(uid, msg.photo[msg.photo.length - 1].file_id, { caption: msg.caption || '', parse_mode: 'HTML' });
      else if (msg.video) await bot.sendVideo(uid, msg.video.file_id, { caption: msg.caption || '', parse_mode: 'HTML' });
      else if (msg.document) await bot.sendDocument(uid, msg.document.file_id, { caption: msg.caption || '', parse_mode: 'HTML' });
      success++;
    } catch (e) {
      fail++;
      if (e.message && (
        e.message.includes('403') ||
        e.message.toLowerCase().includes('blocked') ||
        e.message.toLowerCase().includes('user is deactivated') ||
        e.message.toLowerCase().includes('bot was blocked') ||
        e.message.toLowerCase().includes('chat not found') ||
        e.message.toLowerCase().includes('user not found')
      )) {
        blockedUsers.push(uid);
      }
    }

    if ((i + 1) % batch === 0 || i === userIds.length - 1) {
      const progress = Math.round(((i + 1) / userIds.length) * 100);
      try {
        await bot.editMessageText(cleanMsgBody(`<b>BROADCAST</b>\n├ Progress : <b>${progress}%</b>\n├ Success : <b>${success}</b>\n├ Failed : <b>${fail}</b>\n└ Blocked : <b>${blockedUsers.length}</b>`), { chat_id: chatId, message_id: progressMsgId, parse_mode: 'HTML' });
      } catch (e) {}
    }
    await new Promise(r => setTimeout(r, delay));
  }

  if (blockedUsers.length > 0) {
    const freshUsers = loadJSON(USERS_FILE, {});
    for (const uid of blockedUsers) delete freshUsers[uid];
    saveJSON(USERS_FILE, freshUsers);
    users = freshUsers;
  }

  await bot.sendMessage(chatId, cleanMsgBody(`<b>BROADCAST COMPLETED</b>\n├ Success : <b>${success}</b>\n├ Failed : <b>${fail}</b>\n└ Removed : <b>${blockedUsers.length}</b>`), { parse_mode: 'HTML' });
  delete broadcastState[fromUserId];
}

// ===================================================
// 🔎 OTP EXTRACTOR HELPER
// ===================================================
function extractOtp(message) {
  if (!message) return '???';
  const cleanMsg = String(message).replace(/\n/g, ' ');
  const patterns = [
    /\b(\d{3})[\s\-](\d{3,4})\b/, 
    /(?:code|kode|otp|verif|verification|auth|password|pin)[\s:=\-]*(\d{4,8})/i,
    /\b(\d{8})\b/,
    /\b(\d{7})\b/,
    /\b(\d{6})\b/,
    /\b(\d{5})\b/,
    /\b(\d{4})\b/
  ];
  for (const p of patterns) {
    const m = cleanMsg.match(p);
    if (m) {
      if (m[2] && /^\d+$/.test(m[2])) return m[1] + m[2];
      if (m[1] && m[1].length >= 4 && m[1].length <= 8) return m[1];
    }
  }
  return '???';
}

// ========== /mati ==========
bot.onText(/\/mati/, async (msg) => {
  if (msg.chat.type !== 'private') return;
  const chatId = msg.chat.id;
  const userId = String(msg.from.id);
  if (!isOwner(userId)) return sendMsg(chatId, `<b>Owner only!</b>`);
  await sendMsg(chatId, `<b>BOT WILL STOP IN 3 SECONDS...</b>`);
  setTimeout(() => process.exit(0), 3000);
});

// ========== /settings ==========
bot.onText(/\/settings/, async (msg) => {
  if (msg.chat.type !== 'private') return;
  const chatId = msg.chat.id;
  const userId = String(msg.from.id);
  if (!isOwner(userId)) return sendMsg(chatId, `<b>Owner only!</b>`);
  privateUsers.add(userId);
  await sendMsg(chatId, `╭─〔 <b>SETTINGS PANEL</b> 〕─╮\n└ Please select a menu:`, { reply_markup: getSettingsKeyboard() });
});

// ========== /start ==========
bot.onText(/\/start(?:\s+(.+))?/, async (msg, match) => {
  if (msg.chat.type !== 'private') return;
  let chatId = msg.chat.id, userId = String(msg.from.id), username = msg.from.username || msg.from.first_name || 'User';

  privateUsers.add(userId);

  let isNewUser = !users[userId];
  if (isNewUser) {
    users[userId] = { firstSeen: Date.now(), username };
    saveJSON(USERS_FILE, users);
  } else {
    users[userId].username = username;
    saveJSON(USERS_FILE, users);
  }

  let isSubscribed = await checkSubscription(bot, userId);
  if (!isSubscribed) {
    return bot.sendMessage(chatId, cleanMsgBody(
      `<b>ACCESS LOCKED</b>\n\nTo use this bot, you are <b>REQUIRED</b> to join our channels first.\n\n- Click the buttons below to join\n- Then click <b>I HAVE JOINED</b>`
    ), { parse_mode: 'HTML', reply_markup: getForceJoinKeyboard() });
  }

  await sendWelcomeMessage(chatId, userId, username);
});

// ========== /help ==========
bot.onText(/\/help/, async (msg) => {
  if (msg.chat.type !== 'private') return;
  const chatId = msg.chat.id;
  let helpText = `╭─〔 <b>BOT COMMAND LIST</b> 〕─╮\n`;
  Object.keys(COMMANDS).sort().forEach((cmd) => {
    helpText += `│ <b>${cmd}</b> ${P.arrow} ${COMMANDS[cmd]}\n`;
  });
  helpText += `╰─────────────────────╯`;
  await sendMsg(chatId, helpText);
});

// ========== /bc ==========
bot.onText(/\/bc/, async (msg) => {
  if (msg.chat.type !== 'private') return;
  const chatId = msg.chat.id;
  const userId = String(msg.from.id);
  if (!isOwner(userId)) return sendMsg(chatId, `<b>Owner only!</b>`);
  clearAllModes(userId);
  broadcastState[userId] = true;
  await sendMsg(chatId, `<b>BROADCAST MODE</b>\n├ Send the message you want to broadcast.\n└ Type /batal to cancel.`);
});

// ========== /batal /done ==========
bot.onText(/\/batal|\/done/, async (msg) => {
  if (msg.chat.type !== 'private') return;
  const chatId = msg.chat.id;
  const userId = String(msg.from.id);
  clearAllModes(userId);
  await sendMsg(chatId, `<b>All processes canceled.</b>\n└ You are back to the main menu.`, { reply_markup: getReplyKeyboard(userId) });
});

// ========== UPDATE SETTINGS ==========
function updateSettingsValue(key, value) {
  try {
    let content = fs.readFileSync(SETTINGS_FILE, 'utf8');
    const safeValue = String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    const keyRegex = new RegExp(`(^|\\n)\\s*${key}\\s*:`, 'm');
    const exists = keyRegex.test(content);
    const numericKeys = ['OWNER_ID', 'INTERVAL', 'BROADCAST_DELAY', 'BROADCAST_BATCH'];
    const arrayKeys = ['OWNER_IDS'];

    let newLine;
    if (arrayKeys.includes(key)) {
      const ids = String(value).split(',').map(id => `'${id.trim()}'`).join(', ');
      newLine = `${key}: [${ids}]`;
    } else if (numericKeys.includes(key)) {
      const num = parseInt(value);
      if (isNaN(num)) throw new Error('Must be a number!');
      newLine = `${key}: ${num}`;
    } else {
      newLine = `${key}: '${safeValue}'`;
    }

    if (exists) {
      if (arrayKeys.includes(key)) content = content.replace(new RegExp(`${key}\\s*:\\s*\\[[^\\]]*\\]`), newLine);
      else if (numericKeys.includes(key)) content = content.replace(new RegExp(`${key}\\s*:\\s*[\\d'"]+`), newLine);
      else content = content.replace(new RegExp(`${key}\\s*:\\s*(['"])[^'"]*\\1`), newLine);
    } else {
      if (content.includes('module.exports')) content = content.replace(/module\.exports\s*=\s*\{/, `module.exports = {\n  ${newLine},`);
      else if (content.trim().endsWith('}')) content = content.replace(/\}\s*$/, `  ${newLine}\n}`);
    }

    fs.writeFileSync(SETTINGS_FILE, content, 'utf8');
    delete require.cache[require.resolve('./settings.js')];
    try { const fresh = require('./settings.js'); Object.assign(config, fresh); } catch (e) {}
    return true;
  } catch (e) { console.log('updateSettingsValue error:', e.message); return false; }
}

// ========== CALLBACK QUERY ==========
bot.on('callback_query', async (cb) => {
  let data = cb.data, chatId = cb.message.chat.id, userId = String(cb.from.id), msgId = cb.message.message_id;

  try {
    if (data === 'back_main') {
      clearAllModes(userId);
      await safeEditMsg(chatId, msgId, `╭─〔 <b>MAIN MENU</b> 〕─╮\n└ Please select a menu:`, { reply_markup: getMainKeyboard(userId) });
      await bot.answerCallbackQuery(cb.id, { text: 'Back to main menu' });
      return;
    }

    if (data === 'back_tools') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      clearAllModes(userId);
      await safeEditMsg(chatId, msgId, `╭─〔 <b>TOOLS MENU</b> 〕─╮\n└ Please select:`, { reply_markup: getToolsMenuKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'back_owner_db') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      clearAllModes(userId);
      await safeEditMsg(chatId, msgId, `╭─〔 <b>OWNER DATABASE</b> 〕─╮\n└ Please select:`, { reply_markup: getOwnerDatabaseKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'back_settings') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      clearAllModes(userId);
      await safeEditMsg(chatId, msgId, `╭─〔 <b>SETTINGS PANEL</b> 〕─╮\n└ Please select a menu:`, { reply_markup: getSettingsKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data && data.startsWith('reply_user_')) {
      const targetId = data.replace('reply_user_', '');
      const ownerId = String(cb.from.id);
      if (!isOwner(ownerId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      if (!global.ownerReplyStates) global.ownerReplyStates = {};
      global.ownerReplyStates[ownerId] = targetId;
      await bot.answerCallbackQuery(cb.id, { text: 'Please send your reply.' });
      await sendMsg(chatId, `<b>Send reply for user ${targetId}:</b>`);
      return;
    }

    if (data === 'check_join') {
      let isSubscribed = await checkSubscription(bot, userId);
      if (!isSubscribed) { await bot.answerCallbackQuery(cb.id, { text: 'You have not joined all channels!', show_alert: true }); return; }
      await bot.answerCallbackQuery(cb.id, { text: 'Thank you!' });
      privateUsers.add(userId);
      let username = cb.from.username || cb.from.first_name || 'User';
      await sendWelcomeMessage(chatId, userId, username);
      return;
    }

    let isSubscribed = await checkSubscription(bot, userId);
    if (!isSubscribed && !data.startsWith('settings_')) {
      await bot.answerCallbackQuery(cb.id, { text: 'Must join channels first!', show_alert: true });
      return;
    }

    if (data === 'help_menu') {
      let helpText = `╭─〔 <b>BOT COMMAND LIST</b> 〕─╮\n`;
      Object.keys(COMMANDS).sort().forEach((cmd) => {
        helpText += `│ <b>${cmd}</b> ${P.arrow} ${COMMANDS[cmd]}\n`;
      });
      helpText += `╰─────────────────────╯`;
      await safeEditMsg(chatId, msgId, helpText, { reply_markup: { inline_keyboard: [[backButton('back_main', 'MAIN MENU')]] } });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'tools_menu') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      await safeEditMsg(chatId, msgId, `╭─〔 <b>TOOLS MENU</b> 〕─╮\n└ Please select:`, { reply_markup: getToolsMenuKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'settings_menu') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      await safeEditMsg(chatId, msgId, `╭─〔 <b>SETTINGS PANEL</b> 〕─╮\n└ Please select a menu:`, { reply_markup: getSettingsKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    const settingsMap = {
      'settings_bot_token': { key: 'BOT_TOKEN', label: 'BOT TOKEN', example: '1234567890:ABCdef...' },
      'settings_bot_token_otp': { key: 'BOT_TOKEN_OTP', label: 'TOKEN OTP', example: '1234567890:ABCdef...' },
      'settings_owner_id': { key: 'OWNER_ID', label: 'OWNER ID', example: '8955499856' },
      'settings_owner_link': { key: 'OWNER_LINK', label: 'OWNER LINK', example: 'https://t.me/navvaj' },
      'settings_api_url': { key: 'API_URL', label: 'API URL', example: 'https://...' },
      'settings_interval': { key: 'INTERVAL', label: 'INTERVAL (ms)', example: '5000' },
      'settings_channel1': { key: 'CHANNEL_1', label: 'CHANNEL 1', example: 'thunderemte' },
      'settings_channel2': { key: 'CHANNEL_2', label: 'CHANNEL 2', example: 'monansaa' },
      'settings_support': { key: 'SUPPORT_CHANNEL', label: 'SUPPORT CHANNEL', example: 'ThunderAlonee' },
      'settings_log': { key: 'LOG_CHANNEL_ID', label: 'LOG CHANNEL ID', example: '-1004470763810' },
      'settings_otp_url': { key: 'OTP_GROUP_URL', label: 'OTP GROUP URL', example: 'https://t.me/+...' },
      'settings_bot_username': { key: 'BOT_USERNAME', label: 'BOT USERNAME', example: 'allnumberxnav' },
      'settings_files_dir': { key: 'FILES_DIR', label: 'FILES DIR', example: './files' },
    };

    if (data in settingsMap) {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      const setting = settingsMap[data];
      if (!global.settingsState) global.settingsState = {};
      global.settingsState[userId] = setting.key;
      await safeEditMsg(chatId, msgId,
        `<b>CHANGE ${setting.label}</b>\n├ Send new value.\n├ Example: <code>${setting.example}</code>\n└ /batal to cancel.`,
        { reply_markup: { inline_keyboard: [[backButton('back_settings', 'CANCEL')]] } });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'broadcast_menu') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      clearAllModes(userId);
      broadcastState[userId] = true;
      await safeEditMsg(chatId, msgId,
        `<b>BROADCAST MODE</b>\n├ Send the message you want to broadcast.\n└ /batal to cancel.`,
        { reply_markup: { inline_keyboard: [[backButton('back_tools', 'CANCEL')]] } });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'total_stats') {
      let totalUser = Object.keys(users).length;
      let totalGroup = groups.length;
      let totalOTP = Object.values(otpData).reduce((a, b) => a + b, 0);
      let totalFiles = getCountryFiles().length;
      let totalNumbers = getTotalNumbers();
      let text = `╭─〔 <b>TOTAL STATISTICS</b> 〕─╮
│ Total Users  ${P.arrow} <b>${totalUser}</b>
│ Total Groups ${P.arrow} <b>${totalGroup}</b>
│ Total Files  ${P.arrow} <b>${totalFiles}</b>
│ Total Numbers${P.arrow} <b>${totalNumbers}</b>
│ Total OTP    ${P.arrow} <b>${totalOTP}</b>
╰──────────────────────╯
<b>Version:</b> 10 Unlimited`;
      await safeEditMsg(chatId, msgId, text, { reply_markup: getToolsMenuKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'owner_database') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      clearAllModes(userId);
      await safeEditMsg(chatId, msgId, `╭─〔 <b>OWNER DATABASE</b> 〕─╮\n└ Please select:`, { reply_markup: getOwnerDatabaseKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'backup_database') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      await bot.answerCallbackQuery(cb.id, { text: 'Creating backup...' });
      
      try {
        const zip = new AdmZip();
        if (fs.existsSync(USERS_FILE)) zip.addLocalFile(USERS_FILE);
        if (fs.existsSync(GROUPS_FILE)) zip.addLocalFile(GROUPS_FILE);
        if (fs.existsSync(SETTINGS_FILE)) zip.addLocalFile(SETTINGS_FILE);
        if (fs.existsSync(LOCK_FILE)) zip.addLocalFile(LOCK_FILE);
        const indexFile = path.join(__dirname, 'index.js');
        if (fs.existsSync(indexFile)) zip.addLocalFile(indexFile);
        const pkgFile = path.join(__dirname, 'package.json');
        if (fs.existsSync(pkgFile)) zip.addLocalFile(pkgFile);
        if (fs.existsSync(FILES_DIR)) {
          for (const f of fs.readdirSync(FILES_DIR)) {
            const fp = path.join(FILES_DIR, f);
            if (fs.statSync(fp).isFile()) zip.addLocalFile(fp, 'files');
          }
        }
        const backupName = `backup_nava_${Date.now()}.zip`;
        const backupPath = path.join(__dirname, backupName);
        zip.writeZip(backupPath);
        const sizeKB = (fs.statSync(backupPath).size / 1024).toFixed(2);

        await bot.sendDocument(chatId, backupPath, {
          caption: cleanMsgBody(`<b>DATABASE BACKUP</b>\n├ File  : <code>${backupName}</code>\n├ Size  : <b>${sizeKB} KB</b>\n└ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })}`),
          parse_mode: 'HTML'
        });
        fs.unlinkSync(backupPath);
      } catch (e) {
        await bot.sendMessage(chatId, `<b>Backup failed:</b> ${e.message}`, { parse_mode: 'HTML', reply_markup: getOwnerDatabaseKeyboard() });
      }
      return;
    }

    if (data === 'add_new_file') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      if (!global.addFileState) global.addFileState = {};
      global.addFileState[userId] = true;
      await safeEditMsg(chatId, msgId,
        `<b>ADD NEW FILE NUMBER</b>\n├ Send a .txt file containing numbers.\n└ /done when finished.`,
        { reply_markup: { inline_keyboard: [[backButton('back_owner_db', 'CANCEL')]] } });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'delete_file_menu') {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      await safeEditMsg(chatId, msgId, `╭─〔 <b>DELETE FILE</b> 〕─╮\n└ Select the file to delete:`, { reply_markup: getDeleteFileKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data.startsWith('delete_file_')) {
      if (!isOwner(userId)) { await bot.answerCallbackQuery(cb.id, { text: 'Owner only!', show_alert: true }); return; }
      let fileName = data.replace('delete_file_', '');
      let filePath = findCountryFilePath(fileName);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        await safeEditMsg(chatId, msgId, `<b>File ${fileName} deleted!</b>`, { reply_markup: getDeleteFileKeyboard() });
        await bot.answerCallbackQuery(cb.id, { text: `${fileName} deleted!` });
      } else {
        await safeEditMsg(chatId, msgId, `<b>File not found!</b>`, { reply_markup: getDeleteFileKeyboard() });
        await bot.answerCallbackQuery(cb.id, { text: 'File not found!', show_alert: true });
      }
      return;
    }

    if (data === 'get_number') {
      let countries = getCountryFiles();
      if (countries.length === 0) { await safeEditMsg(chatId, msgId, `<b>No number stock available!</b>`, { reply_markup: { inline_keyboard: [[backButton('back_main', 'MAIN MENU')]] } }); return; }
      await safeEditMsg(chatId, msgId, `╭─〔 <b>SELECT COUNTRY</b> 〕─╮\n└ Please select a country:`, { reply_markup: getNumberKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'get_file_number') {
      let countries = getCountryFiles();
      if (countries.length === 0) { await safeEditMsg(chatId, msgId, `<b>No files available!</b>`, { reply_markup: { inline_keyboard: [[backButton('back_main', 'MAIN MENU')]] } }); return; }
      await safeEditMsg(chatId, msgId, `╭─〔 <b>DOWNLOAD FILE</b> 〕─╮\n└ Select country:`, { reply_markup: getFileNumberKeyboard() });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data.startsWith('country_')) {
      let country = data.replace('country_', '');
      let backKb = { inline_keyboard: [[backButton('get_number', 'SELECT OTHER COUNTRY')], [backButton('back_main', 'MAIN MENU')]] };

      let existingLock = getUserLock(userId);
      if (existingLock && existingLock.country === country && existingLock.numbers.length > 0) {
        let formattedNumbers = existingLock.numbers.map(n => '+' + n);
        let text = `╭─〔 <b>COUNTRY: ${country}</b> 〕─╮\n│ Numbers are still locked for you\n`;
        formattedNumbers.forEach((n, i) => { text += `│ ${i + 1}. ${n}\n`; });
        text += `╰────────────────────╯\n\n<i>Tap a number to copy</i>`;

        let kb = { inline_keyboard: [] };
        formattedNumbers.forEach(n => { kb.inline_keyboard.push([{ text: n, copy_text: { text: n }, style: 'success' }]); });
        kb.inline_keyboard.push([
          { text: styleButton('OTHER RANGE'), callback_data: 'get_number', style: 'primary' },
          { text: styleButton('NEW NUMBER'), callback_data: 'ganti_number_' + country, style: 'success' }
        ]);
        kb.inline_keyboard.push([{ text: styleButton('OTP GROUP'), url: config.OTP_GROUP_URL, style: 'success' }]);
        kb.inline_keyboard.push([backButton('back_main', 'MAIN MENU')]);

        await safeEditMsg(chatId, msgId, text, { reply_markup: kb });
        await bot.answerCallbackQuery(cb.id);
        return;
      }

      let numbers = getAvailableNumbers(country, userId);
      if (numbers.length === 0) { await bot.sendMessage(chatId, `<b>Stock is empty!</b>`, { parse_mode: 'HTML', reply_markup: backKb }); return; }
      let shuffled = [...numbers].sort(() => Math.random() - 0.5);
      let selected = shuffled.slice(0, 5);
      let remaining = shuffled.slice(5);

      let filePath = findCountryFilePath(country);
      fs.writeFileSync(filePath, remaining.join('\n'), 'utf8');
      setUserLock(userId, country, selected);

      let formattedNumbers = selected.map(n => '+' + n.replace(/\D/g, ''));
      let text = `╭─〔 <b>COUNTRY: ${country}</b> 〕─╮\n│ STOCK: <b>${remaining.length}</b>\n│ <b>5 numbers locked for you</b>\n│\n`;
      formattedNumbers.forEach((n, i) => { text += `│ ${i + 1}. ${n}\n`; });
      text += `╰────────────────────╯\n\n<i>Tap a number to copy</i>`;

      let kb = { inline_keyboard: [] };
      formattedNumbers.forEach(n => { kb.inline_keyboard.push([{ text: n, copy_text: { text: n }, style: 'success' }]); });
      kb.inline_keyboard.push([
        { text: styleButton('OTHER RANGE'), callback_data: 'get_number', style: 'primary' },
        { text: styleButton('NEW NUMBER'), callback_data: 'ganti_number_' + country, style: 'success' }
      ]);
      kb.inline_keyboard.push([{ text: styleButton('OTP GROUP'), url: config.OTP_GROUP_URL, style: 'success' }]);
      kb.inline_keyboard.push([backButton('back_main', 'MAIN MENU')]);

      await safeEditMsg(chatId, msgId, text, { reply_markup: kb });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data.startsWith('ganti_number_')) {
      let country = data.replace('ganti_number_', '');
      clearUserLock(userId);
      let numbers = getAvailableNumbers(country, userId);
      if (numbers.length === 0) { await bot.sendMessage(chatId, `<b>Stock is empty!</b>`, { parse_mode: 'HTML' }); return; }
      let shuffled = [...numbers].sort(() => Math.random() - 0.5);
      let selected = shuffled.slice(0, 5);
      let remaining = shuffled.slice(5);

      let filePath = findCountryFilePath(country);
      fs.writeFileSync(filePath, remaining.join('\n'), 'utf8');
      setUserLock(userId, country, selected);

      let formattedNumbers = selected.map(n => '+' + n.replace(/\D/g, ''));
      let text = `╭─〔 <b>COUNTRY: ${country}</b> 〕─╮\n│ STOCK: <b>${remaining.length}</b>\n│ <b>5 new numbers locked!</b>\n│\n`;
      formattedNumbers.forEach((n, i) => { text += `│ ${i + 1}. ${n}\n`; });
      text += `╰────────────────────╯\n\n<i>Tap a number to copy</i>`;

      let kb = { inline_keyboard: [] };
      formattedNumbers.forEach(n => { kb.inline_keyboard.push([{ text: n, copy_text: { text: n }, style: 'success' }]); });
      kb.inline_keyboard.push([
        { text: styleButton('OTHER RANGE'), callback_data: 'get_number', style: 'primary' },
        { text: styleButton('NEW NUMBER'), callback_data: 'ganti_number_' + country, style: 'success' }
      ]);
      kb.inline_keyboard.push([{ text: styleButton('OTP GROUP'), url: config.OTP_GROUP_URL, style: 'success' }]);
      kb.inline_keyboard.push([backButton('back_main', 'MAIN MENU')]);

      await safeEditMsg(chatId, msgId, text, { reply_markup: kb });
      await bot.answerCallbackQuery(cb.id, { text: 'Numbers changed!' });
      return;
    }

    if (data.startsWith('file_')) {
      let country = data.replace('file_', '');
      let numbers = getNumbers(country);
      if (numbers.length === 0) { await bot.sendMessage(chatId, `<b>File is empty!</b>`, { parse_mode: 'HTML' }); return; }
      let formattedNumbers = numbers.map(n => '+' + n.replace(/\D/g, ''));
      let fileName = `${country}_numbers.txt`;
      fs.writeFileSync(fileName, formattedNumbers.join('\n'), 'utf8');
      await bot.sendDocument(chatId, fileName, { caption: cleanMsgBody(`<b>FILE ${country}</b>\n└ TOTAL: <b>${formattedNumbers.length}</b>`), parse_mode: 'HTML' });
      fs.unlinkSync(fileName);
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'traffic') {
      try {
        const antiCacheUrl = `${config.API_URL}${config.API_URL.includes('?') ? '&' : '?'}_t=${Date.now()}`;
        const res = await fetch(antiCacheUrl);
        const data2 = await res.json();
        if (data2 && Array.isArray(data2)) {
          let newOtpData = {};
          for (let entry of data2) {
            let phone = entry[1] || '';
            let countryInfo = getCountryByPhone(phone);
            newOtpData[countryInfo.code] = (newOtpData[countryInfo.code] || 0) + 1;
          }
          for (let key in otpData) newOtpData[key] = (newOtpData[key] || 0) + otpData[key];
          otpData = newOtpData;
        }
      } catch (e) {}
      let top = Object.entries(otpData).sort((a, b) => b[1] - a[1]).slice(0, 10);
      let text = `╭─〔 <b>LIVE TRAFFIC</b> 〕─╮\n`;
      if (top.length === 0) text += `│ No OTP received yet.\n`;
      else {
        top.forEach((item) => {
          let code = item[0], total = item[1];
          let cObj = ALL_COUNTRIES[code];
          let name = cObj ? `${cObj.flag} ${cObj.name}` : code;
          text += `│ ${name} ${P.arrow} <b>${total}</b>\n`;
        });
      }
      text += `╰──────────────────────╯`;

      await safeEditMsg(chatId, msgId, text, {
        reply_markup: {
          inline_keyboard: [
            [{ text: styleButton('REFRESH'), callback_data: 'traffic', style: 'primary' }],
            [backButton('back_main', 'MAIN MENU')]
          ]
        }
      });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    if (data === 'chat_admin') {
      if (!global.chatAdminStates) global.chatAdminStates = {};
      global.chatAdminStates[userId] = true;
      await safeEditMsg(chatId, msgId,
        `<b>CHAT ADMIN</b>\n├ Send your message to the owner\n└ /batal to cancel.`,
        { reply_markup: { inline_keyboard: [[backButton('back_main', 'BACK')]] } });
      await bot.answerCallbackQuery(cb.id);
      return;
    }

    await bot.answerCallbackQuery(cb.id);
  } catch (e) {
    console.log('Callback error:', e.message);
    try { await bot.answerCallbackQuery(cb.id); } catch (err) {}
  }
});

// ========== HANDLE FILE UPLOAD ==========
bot.on('document', async (msg) => {
  let chatId = msg.chat.id;
  let userId = String(msg.from.id);
  if (msg.chat.type !== 'private') return;
  if (!isOwner(userId)) return;
  if (!global.addFileState || !global.addFileState[userId]) return;

  let file = msg.document;
  if (!file.file_name.endsWith('.txt')) { await sendMsg(chatId, `Only .txt files allowed!`); return; }

  try {
    let fileLink = await bot.getFileLink(file.file_id);
    let res = await fetch(fileLink);
    let content = await res.text();
    let numbers = content.split('\n').map(n => n.trim().replace(/\D/g, '')).filter(n => n.length > 0);
    if (numbers.length === 0) { await sendMsg(chatId, `File is empty!`); return; }

    let grouped = {};
    let invalid = [];
    for (let num of numbers) {
      let found = false;
      let sortedCodes = Object.keys(ALL_COUNTRIES).sort((a, b) => ALL_COUNTRIES[b].code.length - ALL_COUNTRIES[a].code.length);
      for (let c of sortedCodes) {
        if (num.startsWith(ALL_COUNTRIES[c].code)) {
          let name = ALL_COUNTRIES[c].name;
          if (!grouped[name]) grouped[name] = { prefix: ALL_COUNTRIES[c].code, numbers: [] };
          grouped[name].numbers.push(num);
          found = true;
          break;
        }
      }
      if (!found) invalid.push(num);
    }

    let resultText = `<b>FILE PROCESSING RESULT</b>\n├ File  : <code>${file.file_name}</code>\n├ Total : <b>${numbers.length}</b>\n`;
    let totalNew = 0, totalExist = 0;
    let groupedEntries = Object.entries(grouped);

    groupedEntries.forEach(([country, data]) => {
      let filePath = findCountryFilePath(country);
      let existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8').split('\n').map(n => n.trim().replace(/\D/g, '')).filter(n => n) : [];
      let newNumbers = data.numbers.filter(n => !existing.includes(n));
      let existNumbers = data.numbers.filter(n => existing.includes(n));

      if (newNumbers.length === 0 && existNumbers.length > 0) {
        resultText += `${country} : <b>${existNumbers.length}</b> already exist\n`;
        totalExist += existNumbers.length;
        return;
      }

      let all = [...new Set([...existing, ...newNumbers])];
      fs.writeFileSync(filePath, all.join('\n'), 'utf8');
      resultText += `${country} : <b>+${newNumbers.length}</b> new (total: <b>${all.length}</b>)\n`;
      totalNew += newNumbers.length;
      totalExist += existNumbers.length;
    });

    if (invalid.length > 0) resultText += `Unrecognized: <b>${invalid.length}</b> numbers\n`;
    await sendMsg(chatId, resultText);

    let countriesAdded = Object.keys(grouped);
    let countryInfo = countriesAdded.length === 1 ? countriesAdded[0] : `${countriesAdded.length} countries`;

    let logText = `<b>NEW FILE ADDED SUCCESSFUL</b>
├ Country     : ${countryInfo}
├ Total Num   : ${totalNew + totalExist}
└ Date        : ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })}`;

    let logKb = {
      inline_keyboard: [
        [{ text: styleButton('START PUSH'), url: `https://t.me/${config.BOT_USERNAME}?start=push`, style: 'success' }]
      ]
    };

    await sendLogToChannel(logText, { reply_markup: logKb });
  } catch (e) {
    await sendMsg(chatId, `<b>Failed:</b> ${e.message}`);
  }
});

// ========== HANDLE MESSAGES ==========
bot.on('message', async (msg) => {
  let chatId = msg.chat.id;
  let userId = String(msg.from.id);
  let text = msg.text;

  // AUTO-SAVE GROUPS
  if (msg.chat.type === 'group' || msg.chat.type === 'supergroup') {
    const grupId = String(msg.chat.id);
    let grupList = loadJSON(GROUPS_FILE, []);
    if (!grupList.includes(grupId)) {
      grupList.push(grupId);
      saveJSON(GROUPS_FILE, grupList);
      console.log(`[PROMO-GRUP] Auto-saved group: ${msg.chat.title} (${grupId})`);
    }
    return;
  }

  if (msg.chat.type !== 'private') return;

  const cleanText = normalizeButtonText(text);

  const KEYBOARD_BUTTONS_NORMALIZED = [
    'COMMAND LIST', 'STATS', 'HELP', 'GET NUMBER', 'GET FILE',
    'LIVE TRAFFIC', 'CHAT ADMIN', 'SETTINGS',
    'BROADCAST', 'TOOLS MENU', 'OWNER DATABASE'
  ];
  const isKeyboardButton = KEYBOARD_BUTTONS_NORMALIZED.includes(cleanText);

  if (isKeyboardButton) {
    if (global.chatAdminStates && global.chatAdminStates[userId]) { delete global.chatAdminStates[userId]; }
    if (global.settingsState && global.settingsState[userId] && cleanText !== 'SETTINGS') { delete global.settingsState[userId]; }
  }

  console.log(`[MSG] user=${userId} text="${text}" clean="${cleanText}"`);

  if (cleanText === 'COMMAND LIST') {
    let helpText = `╭─〔 <b>BOT COMMAND LIST</b> 〕─╮\n`;
    Object.keys(COMMANDS).sort().forEach((cmd) => {
      helpText += `│ <b>${cmd}</b> ${P.arrow} ${COMMANDS[cmd]}\n`;
    });
    helpText += `╰─────────────────────╯\n\n`;
    helpText += `╭─〔 <b>PROMOTION FEATURE</b> 〕─╮\n`;
    helpText += `│ <code>/setpesan</code> ${P.arrow} Set promo message\n`;
    helpText += `│ <code>/hapus</code> ${P.arrow} Delete promo\n`;
    helpText += `│ <code>/auto on/off</code> ${P.arrow} Auto promotion\n`;
    helpText += `│ <code>/setjeda</code> ${P.arrow} Set interval\n`;
    helpText += `│ <code>/promostats</code> ${P.arrow} Promo stats\n`;
    helpText += `│ <code>/backup</code> ${P.arrow} Backup DB\n`;
    helpText += `╰─────────────────────╯`;
    await sendMsg(chatId, helpText);
    return;
  }

  if (cleanText === 'STATS') {
    let totalUser = Object.keys(users).length;
    let totalGroup = groups.length;
    let totalOTP = Object.values(otpData).reduce((a, b) => a + b, 0);
    let totalFiles = getCountryFiles().length;
    let totalNumbers = getTotalNumbers();
    let textStats = `╭─〔 <b>TOTAL STATISTICS</b> 〕─╮
│ Total Users  ${P.arrow} <b>${totalUser}</b>
│ Total Groups ${P.arrow} <b>${totalGroup}</b>
│ Total Files  ${P.arrow} <b>${totalFiles}</b>
│ Total Numbers${P.arrow} <b>${totalNumbers}</b>
│ Total OTP    ${P.arrow} <b>${totalOTP}</b>
╰──────────────────────╯
<b>Version:</b> 10 Unlimited`;
    await sendMsg(chatId, textStats);
    return;
  }

  if (cleanText === 'HELP') {
    let helpText = `╭─〔 <b>HELP MENU</b> 〕─╮
│ This is a premium OTP bot
│ - Get Number : Take OTP numbers
│ - Get File : Download number files
│ - Live Traffic : OTP statistics
│ - Chat Admin : Send message to owner
╰─────────────────────╯

<i>Use the keyboard buttons below to navigate.\nType /start to return to main menu.</i>`;
    await sendMsg(chatId, helpText);
    return;
  }

  if (cleanText === 'GET NUMBER') {
    let countries = getCountryFiles();
    if (countries.length === 0) { await sendMsg(chatId, `<b>No number stock available!</b>`); return; }
    await sendMsg(chatId, `╭─〔 <b>SELECT COUNTRY</b> 〕─╮\n└ Please select a country:`, { reply_markup: getNumberKeyboard() });
    return;
  }

  if (cleanText === 'GET FILE') {
    let countries = getCountryFiles();
    if (countries.length === 0) { await sendMsg(chatId, `<b>No files available!</b>`); return; }
    await sendMsg(chatId, `╭─〔 <b>DOWNLOAD FILE</b> 〕─╮\n└ Select country:`, { reply_markup: getFileNumberKeyboard() });
    return;
  }

  if (cleanText === 'LIVE TRAFFIC') {
    try {
      const antiCacheUrl = `${config.API_URL}${config.API_URL.includes('?') ? '&' : '?'}_t=${Date.now()}`;
      const res = await fetch(antiCacheUrl);
      const data2 = await res.json();
      if (data2 && Array.isArray(data2)) {
        let newOtpData = {};
        for (let entry of data2) {
          let phone = entry[1] || '';
          let countryInfo = getCountryByPhone(phone);
          newOtpData[countryInfo.code] = (newOtpData[countryInfo.code] || 0) + 1;
        }
        for (let key in otpData) newOtpData[key] = (newOtpData[key] || 0) + otpData[key];
        otpData = newOtpData;
      }
    } catch (e) {}
    let top = Object.entries(otpData).sort((a, b) => b[1] - a[1]).slice(0, 10);
    let text2 = `╭─〔 <b>LIVE TRAFFIC</b> 〕─╮\n`;
    if (top.length === 0) text2 += `│ No OTP received yet.\n`;
    else {
      top.forEach((item) => {
        let code = item[0], total = item[1];
        let cObj = ALL_COUNTRIES[code];
        let name = cObj ? `${cObj.flag} ${cObj.name}` : code;
        text2 += `│ ${name} ${P.arrow} <b>${total}</b>\n`;
      });
    }
    text2 += `╰──────────────────────╯`;
    await sendMsg(chatId, text2, { reply_markup: { inline_keyboard: [[{ text: styleButton('REFRESH'), callback_data: 'traffic', style: 'primary' }]] } });
    return;
  }

  if (cleanText === 'CHAT ADMIN') {
    if (!global.chatAdminStates) global.chatAdminStates = {};
    global.chatAdminStates[userId] = true;
    await sendMsg(chatId, `<b>CHAT ADMIN</b>\n├ Send your message to the owner\n└ /batal to cancel.`);
    return;
  }

  if (cleanText === 'SETTINGS') {
    if (!isOwner(userId)) { await sendMsg(chatId, `<b>Owner only!</b>`); return; }
    await sendMsg(chatId, `╭─〔 <b>SETTINGS PANEL</b> 〕─╮\n└ Please select:`, { reply_markup: getSettingsKeyboard() });
    return;
  }

  if (cleanText === 'BROADCAST') {
    if (!isOwner(userId)) { await sendMsg(chatId, `<b>Owner only!</b>`); return; }
    broadcastState[userId] = true;
    await sendMsg(chatId, `<b>BROADCAST MODE</b>\n├ Send the message you want to broadcast.\n└ Type /batal to cancel.`);
    return;
  }

  if (cleanText === 'TOOLS MENU') {
    if (!isOwner(userId)) { await sendMsg(chatId, `<b>Owner only!</b>`); return; }
    await sendMsg(chatId, `╭─〔 <b>TOOLS MENU</b> 〕─╮\n└ Please select:`, { reply_markup: getToolsMenuKeyboard() });
    return;
  }

  if (cleanText === 'OWNER DATABASE') {
    if (!isOwner(userId)) { await sendMsg(chatId, `<b>Owner only!</b>`); return; }
    delete global.addFileState?.[userId];
    await sendMsg(chatId, `╭─〔 <b>OWNER DATABASE</b> 〕─╮\n└ Please select:`, { reply_markup: getOwnerDatabaseKeyboard() });
    return;
  }

  // ========== PROCESS SETTINGS STATE ==========
  if (global.settingsState && global.settingsState[userId]) {
    if (text && (text.startsWith('/batal') || text.startsWith('/done'))) {
      delete global.settingsState[userId];
      await sendMsg(chatId, `<b>Settings canceled.</b>`);
      return;
    }
    const settingKey = global.settingsState[userId];
    delete global.settingsState[userId];
    try {
      let newValue = text.trim();
      if (['INTERVAL', 'BROADCAST_DELAY', 'BROADCAST_BATCH', 'OWNER_ID'].includes(settingKey)) {
        const num = parseInt(newValue);
        if (isNaN(num) || num <= 0) { await sendMsg(chatId, `Must be a positive number!`); return; }
        newValue = num;
      }
      if (updateSettingsValue(settingKey, newValue)) {
        await sendMsg(chatId, `<b>${settingKey} successfully updated!</b>\n├ New value: <code>${newValue}</code>\n└ Restarting in 3 seconds...`);
        setTimeout(() => process.exit(0), 3000);
      } else {
        await sendMsg(chatId, `<b>Failed to update ${settingKey}!</b>`);
      }
    } catch (e) { await sendMsg(chatId, `${e.message}`); }
    return;
  }

  if (broadcastState[userId]) {
    if (text && (text.startsWith('/batal') || text.startsWith('/done'))) return;
    await broadcastMessage(chatId, userId, msg);
    return;
  }

  let isSubscribed = await checkSubscription(bot, userId);
  if (!isSubscribed) {
    return bot.sendMessage(chatId, cleanMsgBody(
      `<b>ACCESS LOCKED</b>\n└ Send /start to re-verify.`
    ), { parse_mode: 'HTML', reply_markup: getForceJoinKeyboard() });
  }

  try {
    if (global.ownerReplyStates && global.ownerReplyStates[userId] && isOwner(userId)) {
      let targetId = global.ownerReplyStates[userId];
      delete global.ownerReplyStates[userId];
      try {
        await bot.sendMessage(parseInt(targetId), cleanMsgBody(`<b>REPLY FROM OWNER:</b>\n\n${text}`), { parse_mode: 'HTML' });
        await sendMsg(chatId, `<b>Sent successfully!</b>`);
      } catch (e) { await sendMsg(chatId, `${e.message}`); }
      return;
    }

    if (global.chatAdminStates && global.chatAdminStates[userId]) {
      delete global.chatAdminStates[userId];
      let ownerId = (config.OWNER_IDS && config.OWNER_IDS[0]) || config.OWNER_ID;
      let caption = `<b>MESSAGE FROM USER</b>\n├ @${msg.from.username || '-'}\n├ <code>${userId}</code>\n└ ${text}`;
      await bot.sendMessage(ownerId, cleanMsgBody(caption), {
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: styleButton('REPLY'), callback_data: 'reply_user_' + userId, style: 'primary' }]] }
      });
      await sendMsg(chatId, `<b>Sent to owner!</b>`);
      return;
    }
  } catch (e) { console.log('Msg error:', e.message); }
});

// ===================================================
// 🚀 OTP MONITORING (WITH COUNTRY FLAGS)
// ===================================================
let previousFingerprintSet = new Set();
let monitorRunning = false;

setInterval(async () => {
  if (monitorRunning) return;
  monitorRunning = true;
  try {
    const antiCacheUrl = `${config.API_URL}${config.API_URL.includes('?') ? '&' : '?'}_t=${Date.now()}`;
    
    let res = await fetch(antiCacheUrl, { 
      timeout: 15000,
      headers: { 'Cache-Control': 'no-cache', 'Pragma': 'no-cache' }
    });
    
    let data = await res.json();
    if (!data || !Array.isArray(data) || data.length === 0) { monitorRunning = false; return; }

    const fingerprint = (i) => {
      const phone = String(i[1] || '').replace(/\D/g, '');
      const msg = String(i[2] || '').substring(0, 60);
      return `${(i[0] || '').toLowerCase()}|${phone}|${msg}`;
    };

    if (previousFingerprintSet.size === 0) {
      for (const entry of data) previousFingerprintSet.add(fingerprint(entry));
      monitorRunning = false;
      return;
    }

    let newEntries = data.filter(i => !previousFingerprintSet.has(fingerprint(i)));
    if (newEntries.length === 0) { monitorRunning = false; return; }

    console.log(`[OTP-MONITOR] ⚡ ${newEntries.length} new OTP detected!`);

    for (let entry of newEntries) {
      let platform = entry[0] || 'UNKNOWN';
      let phone = entry[1] || '';
      let msg = entry[2] || '';
      let otp = extractOtp(msg);

      let cleanApiPhone = phone.replace(/\D/g, '');
      let matchedUserId = null, matchedCountry = null;
      for (let uid in userLocks) {
        let nums = userLocks[uid].numbers || [];
        if (nums.some(n => {
          const nn = n.replace(/\D/g, '');
          return cleanApiPhone.endsWith(nn) || nn.endsWith(cleanApiPhone) || cleanApiPhone.slice(-7) === nn.slice(-7);
        })) {
          matchedUserId = uid;
          matchedCountry = userLocks[uid].country;
          break;
        }
      }

      let countryInfo;
      if (matchedCountry) {
        let found = null;
        for (let key in ALL_COUNTRIES) {
          if (ALL_COUNTRIES[key].name.toLowerCase() === matchedCountry.toLowerCase()) {
            found = { code: key, name: ALL_COUNTRIES[key].name, codeNum: ALL_COUNTRIES[key].code, flag: ALL_COUNTRIES[key].flag };
            break;
          }
        }
        countryInfo = found || getCountryByPhone(phone);
      } else {
        countryInfo = getCountryByPhone(phone);
      }

      let countryCode = countryInfo.code || 'ID';
      let flagEmoji = countryInfo.flag || '🏳️';
      otpData[countryCode] = (otpData[countryCode] || 0) + 1;

      function getAppCode(app) {
        if (!app) return 'APP';
        let u = app.toUpperCase();
        if (u.includes('WHATSAPP BUSINESS') || u.includes('WA BUSINESS')) return 'WAB';
        if (u.includes('WHATSAPP')) return 'WA';
        if (u.includes('TELEGRAM')) return 'TG';
        if (u.includes('GOOGLE') || u.includes('GMAIL')) return 'GG';
        if (u.includes('FACEBOOK') || u.includes('FB')) return 'FB';
        if (u.includes('INSTAGRAM') || u.includes('IG')) return 'IG';
        if (u.includes('TIKTOK')) return 'TT';
        if (u.includes('TWITTER')) return 'TW';
        if (u.includes('LINE')) return 'LN';
        if (u.includes('GRAB')) return 'GRB';
        if (u.includes('SHOPEE')) return 'SP';
        if (u.includes('LAZADA')) return 'LZ';
        if (u.includes('DANA')) return 'DN';
        if (u.includes('OVO')) return 'OV';
        if (u.includes('GOPAY')) return 'GP';
        return u.slice(0, 3);
      }

      let appCode = getAppCode(platform);
      let sensorNomor = sensorPhone(cleanApiPhone);
      
      let otpLine = `${flagEmoji} <b>${countryCode}</b> | <code>${sensorNomor}</code> | <b>${appCode}</b>\n🔑 OTP: <code>${otp}</code>`;

      if (matchedUserId) {
        try {
          await bot.sendMessage(matchedUserId, otpLine, {
            parse_mode: 'HTML',
            reply_markup: {
              inline_keyboard: [
                [{ text: styleButton('COPY OTP'), copy_text: { text: otp }, style: 'success' }],
                [
                  { text: styleButton('NUMBER'), url: 'https://t.me/' + config.BOT_USERNAME, style: 'primary' },
                  { text: styleButton('SUPPORT'), url: 'https://t.me/' + config.SUPPORT_CHANNEL, style: 'primary' }
                ]
              ]
            }
          });
        } catch (e) {}
      }

      let kb = {
        inline_keyboard: [
          [{ text: styleButton('COPY OTP'), copy_text: { text: otp }, style: 'success' }],
          [
            { text: styleButton('NUMBER'), url: 'https://t.me/' + config.BOT_USERNAME, style: 'primary' },
            { text: styleButton('SUPPORT'), url: 'https://t.me/' + config.SUPPORT_CHANNEL, style: 'primary' }
          ]
        ]
      };

      for (let gid of groups) {
        try {
          await botOtp.sendMessage(gid, otpLine, { reply_markup: kb, disable_web_page_preview: true, parse_mode: 'HTML' });
        } catch (e) {}
      }
    }

    previousFingerprintSet = new Set(data.map(fingerprint));
  } catch (e) {
    console.log('OTP Monitoring error:', e.message);
  } finally {
    monitorRunning = false;
  }
}, config.INTERVAL || 1500);

// ========== AUTO REGISTER OTP GROUP ==========
botOtp.on('message', async (msg) => {
  if (['group', 'supergroup'].includes(msg.chat.type)) {
    let cid = String(msg.chat.id);
    if (!groups.includes(cid)) {
      groups.push(cid);
      saveJSON(GROUPS_FILE, groups);
      try { await botOtp.sendMessage(msg.chat.id, `<b>Group registered for OTP!</b>`, { parse_mode: 'HTML' }); } catch (e) {}
    }
  }
});

// ===================================================
// PROMOTION & BROADCASTING FEATURES
// ===================================================

bot.onText(/^\/setpesan(?:\s+([\s\S]+))?/, async (msg, match) => {
  if (msg.chat.type !== 'private') return;
  if (!isPromoOwner(msg)) return sendMsg(msg.chat.id, `<b>Owner only!</b>`);
  const text = match[1];

  if (msg.reply_to_message) {
    const replied = msg.reply_to_message;
    promoData.chatId = msg.chat.id;
    promoData.messageId = replied.message_id;
    promoData.pesan = replied.text || replied.caption || '[Media Message]';
    savePromo();
    return sendMsg(msg.chat.id, `<b>Promo message set from reply!</b>\n├ Mode: <b>FORWARD</b>\n└ Preview: ${promoData.pesan}`);
  }

  if (text) {
    promoData.pesan = text;
    promoData.chatId = null;
    promoData.messageId = null;
    savePromo();
    return sendMsg(msg.chat.id, `Promo message changed (Mode: <b>TEXT</b>):\n└ ${text}`);
  }

  if (!promoData.pesan && !promoData.chatId) {
    return sendMsg(msg.chat.id, `<b>No promo message set.</b>\n├ <b>How to set:</b>\n├ <code>/setpesan promo text</code> ${P.arrow} text mode\n└ Reply any message + <code>/setpesan</code> ${P.arrow} forward mode`);
  }

  let info = `<b>Current promo message:</b>\n`;
  if (promoData.chatId && promoData.messageId) info += `├ Mode: <b>FORWARD</b>\n├ Chat: <code>${promoData.chatId}</code>\n├ Msg: <code>${promoData.messageId}</code>\n└ ${promoData.pesan}`;
  else info += `├ Mode: <b>TEXT</b>\n└ ${promoData.pesan}`;
  sendMsg(msg.chat.id, info);
});

bot.onText(/^\/hapus$/, async (msg) => {
  if (msg.chat.type !== 'private') return;
  if (!isPromoOwner(msg)) return sendMsg(msg.chat.id, `<b>Owner only!</b>`);
  if (!promoData.pesan && !promoData.chatId) return sendMsg(msg.chat.id, `No promo message to delete.`);
  promoData.pesan = null;
  promoData.chatId = null;
  promoData.messageId = null;
  savePromo();
  sendMsg(msg.chat.id, `<b>Promo message successfully deleted!</b>\n└ Reset using /setpesan`);
});

bot.onText(/^\/auto(?:\s+(on|off))?$/, async (msg, match) => {
  if (msg.chat.type !== 'private') return;
  if (!isPromoOwner(msg)) return sendMsg(msg.chat.id, `<b>Owner only!</b>`);
  const arg = match[1] ? match[1].toLowerCase() : null;
  if (!arg) return sendMsg(msg.chat.id, `Auto promotion status: <b>${promoData.auto ? 'ACTIVE' : 'OFF'}</b>\n└ Use: <code>/auto on</code> or <code>/auto off</code>`);
  if (arg === 'on') {
    if (!promoData.pesan && !promoData.chatId) return sendMsg(msg.chat.id, `No promo message set! Set first using <code>/setpesan</code>`);
    promoData.auto = true;
    savePromo();
    startAutoPromosi();
    sendMsg(msg.chat.id, `Auto promotion <b>ACTIVE</b>\n└ Every ${promoData.jeda} seconds`);
  } else {
    promoData.auto = false;
    savePromo();
    stopAutoPromosi();
    sendMsg(msg.chat.id, `Auto promotion <b>DISABLED</b>.`);
  }
});

bot.onText(/^\/setjeda(?:\s+(\d+)\s*([dms]?))?$/, async (msg, match) => {
  if (msg.chat.type !== 'private') return;
  if (!isPromoOwner(msg)) return sendMsg(msg.chat.id, `<b>Owner only!</b>`);
  if (!match[1]) return sendMsg(msg.chat.id, `Current interval: <b>${promoData.jeda} seconds</b>\n├ <code>/setjeda 5d</code> ${P.arrow} 5 days\n├ <code>/setjeda 10m</code> ${P.arrow} 10 minutes\n└ <code>/setjeda 30s</code> ${P.arrow} 30 seconds`);
  const angka = parseInt(match[1]);
  const satuan = (match[2] || 's').toLowerCase();
  let detik = angka;
  if (satuan === 'm') detik = angka * 60;
  else if (satuan === 'd') detik = angka * 86400;
  if (detik < 30) return sendMsg(msg.chat.id, `Minimum interval is 30 seconds.`);
  promoData.jeda = detik;
  savePromo();
  if (promoData.auto) startAutoPromosi();
  sendMsg(msg.chat.id, `Interval set to <b>${detik} seconds</b>\n└ (${angka}${satuan})`);
});

bot.onText(/^\/backup$/, async (msg) => {
  if (msg.chat.type !== 'private') return;
  if (!isPromoOwner(msg)) return sendMsg(msg.chat.id, `<b>Owner only!</b>`);
  const chatId = msg.chat.id;
  await sendMsg(chatId, `Creating backup...`);
  try {
    const zip = new AdmZip();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const zipName = `backup-${timestamp}.zip`;
    const zipPath = path.join(BACKUP_DIR, zipName);
    const files = ['index.js', 'package.json', 'settings.js', 'users.json', 'grup.json', 'promo.json', 'locked_numbers.json'];
    files.forEach(f => {
      const fp = path.join(__dirname, f);
      if (fs.existsSync(fp)) zip.addLocalFile(fp);
    });
    if (fs.existsSync(FILES_DIR)) {
      fs.readdirSync(FILES_DIR).forEach(f => {
        const fp = path.join(FILES_DIR, f);
        if (fs.statSync(fp).isFile()) zip.addLocalFile(fp, 'files');
      });
    }
    zip.writeZip(zipPath);
    await bot.sendDocument(chatId, zipPath, {
      caption: cleanMsgBody(`<b>Backup successful</b>\n└ ${new Date().toLocaleString('en-US', { timeZone: 'Asia/Jakarta' })}`),
      parse_mode: 'HTML'
    });
    fs.unlinkSync(zipPath);
  } catch (e) {
    console.error(e);
    sendMsg(chatId, `Backup failed: ${e.message}`);
  }
});

bot.onText(/^\/promostats$/, async (msg) => {
  if (msg.chat.type !== 'private') return;
  if (!isPromoOwner(msg)) return sendMsg(msg.chat.id, `<b>Owner only!</b>`);
  const grupList = loadJSON(GROUPS_FILE, []);
  const userList = loadJSON(USERS_FILE, {});
  let pesanInfo = 'Not set';
  if (promoData.chatId && promoData.messageId) pesanInfo = `FORWARD - ${promoData.pesan}`;
  else if (promoData.pesan) pesanInfo = `TEXT - ${promoData.pesan}`;
  sendMsg(msg.chat.id,
    `<b>Promotion Statistics</b>\n├ Total users : <b>${Object.keys(userList).length}</b>\n├ Total groups: <b>${grupList.length}</b>\n├ Auto promo  : <b>${promoData.auto ? 'ACTIVE' : 'OFF'}</b>\n├ Interval    : <b>${promoData.jeda} seconds</b>\n└ Message     : ${pesanInfo}`
  );
});

bot.on('new_chat_members', async (msg) => {
  if (!['group', 'supergroup'].includes(msg.chat.type)) return;
  let me;
  try { me = await bot.getMe(); } catch (e) { return; }
  msg.new_chat_members.forEach(member => {
    if (member.id === me.id) {
      const grupId = String(msg.chat.id);
      let grupList = loadJSON(GROUPS_FILE, []);
      if (!grupList.includes(grupId)) {
        grupList.push(grupId);
        saveJSON(GROUPS_FILE, grupList);
        console.log(`[PROMO-GRUP] Bot added to: ${msg.chat.title} (${grupId})`);
      }
    }
  });
});

// ========== START ==========
console.log(`
╔══════════════════════════════════════════╗
║   XNAV PREMIUM BOT RUNNING (ENG)!         ║
╠══════════════════════════════════════════╗
║  - Force Join: 2 Channels                ║
║  - Settings Panel Working                ║
║  - Anti-Cache API (Always Fresh)         ║
║  - OTP Find Removed                      ║
║  - World Country Flags (Groups)          ║
║  - Permanent OTP Notifications           ║
╚══════════════════════════════════════════╝
`);

process.on('uncaughtException', (err) => console.error('Uncaught:', err.message));
process.on('unhandledRejection', (r) => console.error('Unhandled:', r));
bot.on('polling_error', (e) => console.error('Polling bot:', e.message));
botOtp.on('polling_error', (e) => console.error('Polling botOtp:', e.message));