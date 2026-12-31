#!/usr/bin/env bash
# The test copies of the game on Archleo (README.md, "Copie di prova"). Runs there, never on the public site.
#   pubblica.sh develop              the branch develop as it is on GitHub (called by the timer every three minutes)
#   pubblica.sh staging <ramo>       a branch sent there with git push, published or not
#   pubblica.sh indietro <ambiente>  back to the copy before
#   pubblica.sh stato
# A copy goes online only after it has loaded to the end in a browser; otherwise the one before stays.
set -euo pipefail
export PATH=/usr/local/bin:/usr/bin:/bin
BASE=${BASE:-$HOME/bologna-prove}; REPO=$BASE/repo.git; WWW=$BASE/www; KEEP=3
now() { readlink "$WWW/$1" 2>/dev/null || true; }
swap() { ln -sfn "$2" "$WWW/.$1.new"; mv -T "$WWW/.$1.new" "$WWW/$1"; }

case "${1:-stato}" in
  stato) for e in develop staging; do echo "$e: $(cat "$WWW/$e/ambiente.json" 2>/dev/null || echo 'niente')"; done; exit 0;;
  indietro)
    env=${2:?quale ambiente?}; cur=$(basename "$(now "$env")")
    prev=$(ls -1 "$WWW/copie" | grep "^$env-" | sort | awk -v c="$cur" '$0<c' | tail -1); [ -n "$prev" ] || { echo "nessuna copia prima di questa"; exit 1; }
    swap "$env" "copie/$prev"; echo "$env: tornato a $prev"; exit 0;;
  develop) env=develop; ref=refs/remotes/github/develop; name=develop;;
  staging) env=staging; name=${2:?quale ramo?}; ref=refs/heads/$name;;
  *) echo "uso: pubblica.sh develop | staging <ramo> | indietro <ambiente> | stato"; exit 1;;
esac
[[ $name =~ ^[A-Za-z0-9._/-]+$ ]] || { echo "nome di ramo non valido"; exit 1; }

exec 9>"$BASE/lavoro.lock"; flock -w 900 9
[ "$env" = develop ] && git -C "$REPO" fetch -q --prune github
sha=$(git -C "$REPO" rev-parse --verify "$ref^{commit}"); short=${sha:0:7}
# nothing new, or a commit that has already failed
if [ "$env" = develop ] && [ "$(cat "$BASE/ultimo-develop" 2>/dev/null || true)" = "$sha" ]; then exit 0; fi

mkdir -p "$WWW/copie"; copy=$env-$(date +%Y%m%d-%H%M%S)-$short; dir=$WWW/copie/$copy
mkdir "$dir"; git -C "$REPO" archive "$sha" | tar -x -C "$dir"
printf '{"ambiente":"%s","ramo":"%s","commit":"%s","data":"%s"}\n' "$env" "$name" "$short" "$(git -C "$REPO" show -s --format=%cd --date=format:'%d/%m %H:%M' "$sha")" > "$dir/ambiente.json"
echo "$env: provo $name $short"
export CHROME=/usr/bin/chromium
ulimit -c 0      # a browser that crashes must not fill the disk with dumps
ok=1; nice -n 19 timeout -k 10 300 node "$BASE/controllo.mjs" "$dir" 9>&- || ok=0
[ "$env" = develop ] && echo "$sha" > "$BASE/ultimo-develop"
if [ $ok = 0 ]; then rm -rf "$dir"; echo "$env: $name $short NON si carica: resta la copia di prima"; exit 1; fi
swap "$env" "copie/$copy"; echo "$env: online $name $short"
ls -1 "$WWW/copie" | grep "^$env-" | sort | head -n -$KEEP | while read -r old; do rm -rf "${WWW:?}/copie/${old:?}"; done
