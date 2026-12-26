#!/usr/bin/env bash
set -euo pipefail

REPO="C1ean-dev/Lira"
CACHE_URL="https://p01--lira--tj9yvq5j5cgs.code.run/updates/lira/latest"
GITHUB_API_URL="https://api.github.com/repos/${REPO}/releases/latest"
RELEASE_DOWNLOAD_BASE="https://github.com/${REPO}/releases/download"

PLATFORM="${LIRA_PLATFORM:-}"
DOWNLOAD_ONLY="${LIRA_DOWNLOAD_ONLY:-0}"
SILENT="${LIRA_SILENT:-0}"
NO_LAUNCH="${LIRA_NO_LAUNCH:-0}"
DEST_DIR="${LIRA_DIR:-}"

usage() {
  cat <<'EOF'
Lira Installer

Uso:
  bash <(curl -fsSL https://raw.githubusercontent.com/C1ean-dev/Lira/main/install.sh)
  bash <(curl -fsSL https://raw.githubusercontent.com/C1ean-dev/Lira/main/install.sh) [opcoes]

Opcoes:
  --windows, --exe   Baixa/instala o instalador Windows (.exe)
  --android, --apk   Baixa o pacote Android (.apk)
  --download-only    Apenas baixa e verifica o SHA-256 sem executar o instalador
  --silent           Passa /S ao instalador Windows (instalacao silenciosa)
  --no-launch        Passa /NOLAUNCH ao instalador Windows (nao abre o app ao terminar)
  --dir <pasta>      Diretorio onde salvar o arquivo baixado
  -h, --help         Mostra esta ajuda

Variaveis de ambiente equivalentes:
  LIRA_PLATFORM=windows|android, LIRA_DOWNLOAD_ONLY=1, LIRA_SILENT=1,
  LIRA_NO_LAUNCH=1, LIRA_DIR=<pasta>
EOF
}

log() {
  printf '[Lira] %s\n' "$*" >&2
}

warn() {
  printf '[Lira] Aviso: %s\n' "$*" >&2
}

fail() {
  printf '[Lira] Erro: %s\n' "$*" >&2
  exit 1
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --windows|--exe)
      PLATFORM="windows"
      shift
      ;;
    --android|--apk)
      PLATFORM="android"
      shift
      ;;
    --download-only)
      DOWNLOAD_ONLY="1"
      shift
      ;;
    --silent)
      SILENT="1"
      shift
      ;;
    --no-launch)
      NO_LAUNCH="1"
      shift
      ;;
    --dir)
      [[ $# -ge 2 ]] || fail "A opcao --dir exige um caminho."
      DEST_DIR="$2"
      shift 2
      ;;
    --dir=*)
      DEST_DIR="${1#*=}"
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      fail "Opcao desconhecida: $1 (use --help para ver as opcoes)."
      ;;
  esac
done

command -v curl >/dev/null 2>&1 || fail "curl nao encontrado. Instale o curl e tente novamente."

detect_env() {
  local uname_s uname_o
  uname_s="$(uname -s 2>/dev/null || echo unknown)"
  uname_o="$(uname -o 2>/dev/null || echo unknown)"
  case "$uname_s" in
    MINGW*|MSYS*|CYGWIN*)
      printf 'windows-msys'
      return
      ;;
  esac
  if [[ -n "${WSL_DISTRO_NAME:-}" ]] || grep -qiE '(microsoft|wsl)' /proc/version 2>/dev/null; then
    printf 'wsl'
    return
  fi
  if [[ "$uname_o" == "Android" ]] || [[ "${PREFIX:-}" == *"com.termux"* ]]; then
    printf 'android-termux'
    return
  fi
  printf 'unix'
}

ENV_KIND="$(detect_env)"

if [[ -z "$PLATFORM" ]]; then
  case "$ENV_KIND" in
    windows-msys|wsl)
      PLATFORM="windows"
      ;;
    android-termux)
      PLATFORM="android"
      ;;
    *)
      cat >&2 <<'EOF'
[Lira] Atualmente o Lira publica instaladores prontos apenas para Windows (.exe) e Android (.apk).

Para baixar um dos pacotes mesmo assim:
  bash <(curl -fsSL https://raw.githubusercontent.com/C1ean-dev/Lira/main/install.sh) --windows --download-only
  bash <(curl -fsSL https://raw.githubusercontent.com/C1ean-dev/Lira/main/install.sh) --android --download-only

Para executar via codigo-fonte neste sistema:
  git clone https://github.com/C1ean-dev/Lira.git && cd Lira && npm install && npm run dev
EOF
      exit 1
      ;;
  esac
fi

case "$PLATFORM" in
  windows) ASSET_EXT=".exe" ;;
  android) ASSET_EXT=".apk" ;;
  *) fail "Plataforma invalida: ${PLATFORM} (use windows ou android)." ;;
esac

# Parse release JSON and emit 3 tab-separated fields: tag_name, asset_name, sha256_hex (optional).
# Rejects draft, prerelease, and (when check_stale=1) stale cache payloads.
parse_release_json() {
  local json_file="$1"
  local ext="$2"
  local check_stale="$3"
  local out=""

  if command -v jq >/dev/null 2>&1; then
    if out="$(jq -r --arg ext "$ext" --argjson checkStale "$check_stale" '
      if (.draft == true) or (.prerelease == true) or ($checkStale == 1 and .stale == true) then
        empty
      elif ((.tag_name // "") | test("^v?[0-9]+\\.[0-9]+\\.[0-9]+$")) and ((.assets | type) == "array") then
        ([.assets[] | select((.name // "") | ascii_downcase | endswith($ext))][0]) as $a |
        if $a == null then empty
        else
          (($a.digest // "") | if test("^sha256:[a-fA-F0-9]{64}$") then .[7:] | ascii_downcase else "" end) as $dig |
          "\(.tag_name)\t\($a.name)\t\($dig)"
        end
      else
        empty
      end
    ' < "$json_file" 2>/dev/null)"; then
      [[ -n "$out" ]] && printf '%s\n' "$out"
      return 0
    fi
  fi

  if command -v python3 >/dev/null 2>&1; then
    if out="$(python3 -c '
import json, re, sys
ext, check_stale = sys.argv[1].lower(), sys.argv[2] == "1"
data = json.load(sys.stdin)
if not isinstance(data, dict):
    sys.exit(0)
if data.get("draft") is True or data.get("prerelease") is True or (check_stale and data.get("stale") is True):
    sys.exit(0)
tag = data.get("tag_name") or ""
if not isinstance(tag, str) or not re.match(r"^v?\d+\.\d+\.\d+$", tag):
    sys.exit(0)
assets = data.get("assets")
if not isinstance(assets, list):
    sys.exit(0)
for asset in assets:
    if not isinstance(asset, dict):
        continue
    name = asset.get("name")
    if isinstance(name, str) and name.lower().endswith(ext):
        digest = asset.get("digest") or ""
        m = re.match(r"^sha256:([a-fA-F0-9]{64})$", digest) if isinstance(digest, str) else None
        dig = m.group(1).lower() if m else ""
        sys.stdout.write(f"{tag}\t{name}\t{dig}\n")
        break
' "$ext" "$check_stale" < "$json_file" 2>/dev/null)"; then
      [[ -n "$out" ]] && printf '%s\n' "$out"
      return 0
    fi
  fi

  if command -v node >/dev/null 2>&1; then
    if out="$(node -e '
      const fs = require("node:fs");
      const [ext, checkStale] = process.argv.slice(1);
      const data = JSON.parse(fs.readFileSync(0, "utf8"));
      if (!data || typeof data !== "object" || data.draft === true || data.prerelease === true || (checkStale === "1" && data.stale === true)) process.exit(0);
      if (typeof data.tag_name !== "string" || !/^v?\d+\.\d+\.\d+$/.test(data.tag_name) || !Array.isArray(data.assets)) process.exit(0);
      const asset = data.assets.find(a => a && typeof a.name === "string" && a.name.toLowerCase().endsWith(ext));
      if (!asset) process.exit(0);
      const m = typeof asset.digest === "string" ? /^sha256:([a-f0-9]{64})$/i.exec(asset.digest) : null;
      process.stdout.write(`${data.tag_name}\t${asset.name}\t${m ? m[1].toLowerCase() : ""}\n`);
    ' "$ext" "$check_stale" < "$json_file" 2>/dev/null)"; then
      [[ -n "$out" ]] && printf '%s\n' "$out"
      return 0
    fi
  fi

  # Zero-dependency fallback JSON scanner in pure awk (tracks string literals, escapes, and brace/array depth).
  awk -v ext="$ext" -v check_stale="$check_stale" '
    { buf = buf $0 "\n" }
    END {
      n = length(buf)
      i = 1
      depth = 0
      in_assets = 0
      assets_arr_depth = 0
      arr_depth = 0
      expect_val = 0
      cur_key = ""
      tag = ""; draft = 0; prerelease = 0; stale = 0
      a_name = ""; a_digest = ""; found = 0; best_name = ""; best_digest = ""

      while (i <= n) {
        c = substr(buf, i, 1)
        if (c ~ /[ \t\r\n]/) { i++; continue }
        if (c == "{") {
          if (depth == 1 && cur_key == "assets") { expect_val = 0; cur_key = "" }
          depth++
          if (in_assets && depth == 2 && arr_depth == assets_arr_depth) {
            a_name = ""; a_digest = ""
          }
          expect_val = 0; cur_key = ""; i++; continue
        }
        if (c == "}") {
          if (in_assets && depth == 2 && arr_depth == assets_arr_depth) {
            lower_name = tolower(a_name)
            if (!found && length(lower_name) >= length(ext) && substr(lower_name, length(lower_name) - length(ext) + 1) == ext) {
              best_name = a_name
              best_digest = a_digest
              found = 1
            }
          }
          depth--; expect_val = 0; cur_key = ""; i++; continue
        }
        if (c == "[") {
          arr_depth++
          if (depth == 1 && expect_val && cur_key == "assets") {
            in_assets = 1
            assets_arr_depth = arr_depth
          }
          expect_val = 0; cur_key = ""; i++; continue
        }
        if (c == "]") {
          if (in_assets && arr_depth == assets_arr_depth) { in_assets = 0 }
          arr_depth--; expect_val = 0; cur_key = ""; i++; continue
        }
        if (c == ":") { expect_val = 1; i++; continue }
        if (c == ",") { expect_val = 0; cur_key = ""; i++; continue }
        if (c == "\"") {
          i++
          str = ""
          while (i <= n) {
            ch = substr(buf, i, 1)
            if (ch == "\\") {
              i++
              esc = substr(buf, i, 1)
              if (esc == "\"" || esc == "\\" || esc == "/") str = str esc
              else if (esc == "n") str = str "\n"
              else if (esc == "r") str = str "\r"
              else if (esc == "t") str = str "\t"
              else str = str esc
              i++
            } else if (ch == "\"") {
              i++; break
            } else {
              str = str ch; i++
            }
          }
          if (!expect_val) {
            cur_key = str
          } else {
            if (depth == 1 && !in_assets && cur_key == "tag_name") tag = str
            else if (in_assets && depth == 2 && arr_depth == assets_arr_depth) {
              if (cur_key == "name") a_name = str
              else if (cur_key == "digest") a_digest = str
            }
            expect_val = 0; cur_key = ""
          }
          continue
        }
        # Primitive literal (true/false/null/number)
        tok = ""
        while (i <= n) {
          ch = substr(buf, i, 1)
          if (ch ~ /[,}\][ \t\r\n]/) break
          tok = tok ch; i++
        }
        if (expect_val && depth == 1 && !in_assets) {
          if (cur_key == "draft" && tok == "true") draft = 1
          else if (cur_key == "prerelease" && tok == "true") prerelease = 1
          else if (cur_key == "stale" && tok == "true") stale = 1
        }
        expect_val = 0; cur_key = ""
      }

      if (draft || prerelease || (check_stale == 1 && stale)) exit 0
      if (tag !~ /^v?[0-9]+\.[0-9]+\.[0-9]+$/) exit 0
      if (!found || best_name == "") exit 0
      dig = ""
      if (tolower(best_digest) ~ /^sha256:[a-f0-9]{64}$/) dig = substr(tolower(best_digest), 8)
      printf "%s\t%s\t%s\n", tag, best_name, dig
    }
  ' "$json_file"
}

TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/lira-install.XXXXXX")"
WIN_TEMP_FILE=""
cleanup() {
  rm -rf "$TMP_DIR" 2>/dev/null || true
  if [[ -n "$WIN_TEMP_FILE" && -f "$WIN_TEMP_FILE" ]]; then
    rm -f "$WIN_TEMP_FILE" 2>/dev/null || true
  fi
}
trap cleanup EXIT

fetch_release_info() {
  local meta_file="${TMP_DIR}/release.json"
  local parsed=""

  log "Consultando ultima versao no servidor do Lira..."
  if curl -fsS --proto '=https' --tlsv1.2 --connect-timeout 10 --max-time 25 \
      -H 'Accept: application/json' -H 'User-Agent: lira-install-script' \
      "$CACHE_URL" -o "$meta_file" 2>/dev/null; then
    parsed="$(parse_release_json "$meta_file" "$ASSET_EXT" 1)"
  fi

  if [[ -z "$parsed" ]]; then
    warn "Servidor de cache indisponivel ou desatualizado; consultando GitHub Releases..."
    if curl -fsS --proto '=https' --tlsv1.2 --connect-timeout 10 --max-time 15 \
        -H 'Accept: application/vnd.github+json' -H 'User-Agent: lira-install-script' \
        "$GITHUB_API_URL" -o "$meta_file" 2>/dev/null; then
      parsed="$(parse_release_json "$meta_file" "$ASSET_EXT" 0)"
    fi
  fi

  [[ -n "$parsed" ]] || fail "Nao foi possivel obter os metadados da ultima versao do Lira."
  printf '%s\n' "$parsed"
}

RELEASE_INFO="$(fetch_release_info)"
IFS=$'\t' read -r TAG_NAME ASSET_NAME EXPECTED_SHA256 <<<"$RELEASE_INFO"

if [[ ! "$TAG_NAME" =~ ^v?[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  fail "Versao retornada invalida: ${TAG_NAME}"
fi
if [[ ! "$ASSET_NAME" =~ ^[A-Za-z0-9._\ -]+$ ]] || [[ "$ASSET_NAME" == *".."* ]]; then
  fail "Nome de arquivo retornado invalido: ${ASSET_NAME}"
fi
LOWER_ASSET="$(printf '%s' "$ASSET_NAME" | tr '[:upper:]' '[:lower:]')"
if [[ "$LOWER_ASSET" != *"$ASSET_EXT" ]]; then
  fail "Arquivo retornado nao corresponde a plataforma ${PLATFORM}: ${ASSET_NAME}"
fi

ENCODED_NAME="${ASSET_NAME// /%20}"
DOWNLOAD_URL="${RELEASE_DOWNLOAD_BASE}/${TAG_NAME}/${ENCODED_NAME}"

WILL_RUN_INSTALLER=0
if [[ "$DOWNLOAD_ONLY" != "1" && "$PLATFORM" == "windows" && ( "$ENV_KIND" == "windows-msys" || "$ENV_KIND" == "wsl" ) ]]; then
  WILL_RUN_INSTALLER=1
fi

if [[ -n "$DEST_DIR" ]]; then
  mkdir -p "$DEST_DIR"
  TARGET_FILE="${DEST_DIR%/}/${ASSET_NAME}"
elif [[ "$WILL_RUN_INSTALLER" == "1" ]]; then
  if [[ "$ENV_KIND" == "wsl" ]]; then
    WIN_TEMP_RAW="$(cmd.exe /c echo %TEMP% 2>/dev/null | tr -d '\r\n')"
    if [[ -n "$WIN_TEMP_RAW" ]] && command -v wslpath >/dev/null 2>&1; then
      WSL_WIN_TEMP="$(wslpath -u "$WIN_TEMP_RAW")"
      TARGET_FILE="${WSL_WIN_TEMP%/}/${ASSET_NAME}"
      WIN_TEMP_FILE="$TARGET_FILE"
    else
      TARGET_FILE="${TMP_DIR}/${ASSET_NAME}"
    fi
  else
    TARGET_FILE="${TMP_DIR}/${ASSET_NAME}"
  fi
else
  if [[ "$ENV_KIND" == "android-termux" && -d "${HOME}/storage/downloads" ]]; then
    TARGET_FILE="${HOME}/storage/downloads/${ASSET_NAME}"
  elif [[ -d "${HOME}/Downloads" ]]; then
    TARGET_FILE="${HOME}/Downloads/${ASSET_NAME}"
  else
    TARGET_FILE="./${ASSET_NAME}"
  fi
fi

PARTIAL_FILE="${TARGET_FILE}.part"
log "Baixando Lira ${TAG_NAME} (${ASSET_NAME})..."
if ! curl -fL --proto '=https' --tlsv1.2 --retry 2 --connect-timeout 15 --progress-bar \
    -H 'User-Agent: lira-install-script' \
    -o "$PARTIAL_FILE" "$DOWNLOAD_URL"; then
  rm -f "$PARTIAL_FILE" 2>/dev/null || true
  fail "Falha ao baixar ${DOWNLOAD_URL}"
fi
mv -f "$PARTIAL_FILE" "$TARGET_FILE"

compute_sha256() {
  local file="$1"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$file" | awk '{print tolower($1)}'
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$file" | awk '{print tolower($1)}'
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 "$file" | awk '{print tolower($NF)}'
  elif command -v powershell.exe >/dev/null 2>&1; then
    local win_path="$file"
    if command -v cygpath >/dev/null 2>&1; then win_path="$(cygpath -w "$file")"
    elif command -v wslpath >/dev/null 2>&1; then win_path="$(wslpath -w "$file")"
    fi
    LIRA_HASH_PATH="$win_path" powershell.exe -NoProfile -Command '(Get-FileHash -Algorithm SHA256 -LiteralPath $env:LIRA_HASH_PATH).Hash.ToLowerInvariant()' | tr -d '\r\n'
  else
    return 1
  fi
}

if [[ -n "$EXPECTED_SHA256" ]]; then
  log "Verificando integridade SHA-256..."
  ACTUAL_SHA256="$(compute_sha256 "$TARGET_FILE" || true)"
  if [[ -z "$ACTUAL_SHA256" ]]; then
    rm -f "$TARGET_FILE" 2>/dev/null || true
    fail "Nenhuma ferramenta de SHA-256 disponivel para verificar o instalador."
  fi
  if [[ "$ACTUAL_SHA256" != "$EXPECTED_SHA256" ]]; then
    rm -f "$TARGET_FILE" 2>/dev/null || true
    fail "Falha na verificacao SHA-256! Esperado ${EXPECTED_SHA256}, obtido ${ACTUAL_SHA256}."
  fi
  log "Integridade SHA-256 confirmada."
fi

if [[ "$WILL_RUN_INSTALLER" == "1" ]]; then
  WIN_PATH="$TARGET_FILE"
  if [[ "$ENV_KIND" == "windows-msys" ]] && command -v cygpath >/dev/null 2>&1; then
    WIN_PATH="$(cygpath -w "$TARGET_FILE")"
  elif [[ "$ENV_KIND" == "wsl" ]] && command -v wslpath >/dev/null 2>&1; then
    WIN_PATH="$(wslpath -w "$TARGET_FILE")"
  fi

  log "Iniciando instalador do Lira ${TAG_NAME}..."
  if command -v powershell.exe >/dev/null 2>&1; then
    LIRA_INSTALLER_PATH="$WIN_PATH" \
    LIRA_INSTALLER_SILENT="$SILENT" \
    LIRA_INSTALLER_NOLAUNCH="$NO_LAUNCH" \
    powershell.exe -NoProfile -ExecutionPolicy Bypass -Command '
      $argsList = @()
      if ($env:LIRA_INSTALLER_SILENT -eq "1") { $argsList += "/S" }
      if ($env:LIRA_INSTALLER_NOLAUNCH -eq "1") { $argsList += "/NOLAUNCH" }
      if ($argsList.Count -gt 0) {
        $p = Start-Process -FilePath $env:LIRA_INSTALLER_PATH -ArgumentList $argsList -Wait -PassThru
      } else {
        $p = Start-Process -FilePath $env:LIRA_INSTALLER_PATH -Wait -PassThru
      }
      exit $p.ExitCode
    '
  else
    args=()
    [[ "$SILENT" == "1" ]] && args+=("/S")
    [[ "$NO_LAUNCH" == "1" ]] && args+=("/NOLAUNCH")
    "$TARGET_FILE" "${args[@]}"
  fi
  log "Instalacao concluida!"
else
  log "Arquivo salvo em: ${TARGET_FILE}"
  if [[ "$ENV_KIND" == "android-termux" && "$DOWNLOAD_ONLY" != "1" ]] && command -v termux-open >/dev/null 2>&1; then
    log "Abrindo APK para instalacao..."
    termux-open "$TARGET_FILE"
  fi
fi
