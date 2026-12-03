#!/bin/sh
set -eu

destination=/usr/share/nexo/sources
mkdir -p "$destination/alpine"
cp /lib/apk/db/installed "$destination/alpine-installed.txt"
cp /etc/apk/repositories "$destination/alpine-repositories.txt"

# Use the original inventory, not the tools added to this disposable build stage.
awk -F: '
    /^P:/ { package=$2 }
    /^V:/ { version=$2 }
    /^L:/ { license=$2 }
    /^o:/ { origin=$2 }
    /^c:/ { commit=$2 }
    /^$/ {
        print package "\t" version "\t" license "\t" origin "\t" commit
        package=version=license=origin=commit=""
    }
' "$destination/alpine-installed.txt" > "$destination/alpine-packages.tsv"

apk add --no-cache abuild curl
DISTFILES_MIRROR="https://distfiles.alpinelinux.org/distfiles/v$(cut -d. -f1,2 /etc/alpine-release)"
export DISTFILES_MIRROR
awk -F '\t' '$3 ~ /GPL/ { print $4 "\t" $5 "\t" $2 }' \
    "$destination/alpine-packages.tsv" | sort -u > "$destination/alpine-sources.tsv"

while read -r origin commit version; do
    test -n "$commit"
    directory="/tmp/nexo-aports/$origin"
    mkdir -p "$directory"
    # These base-image packages come from main. An upstream move fails the build
    # instead of silently publishing a binary without its corresponding source.
    url="https://gitlab.alpinelinux.org/alpine/aports/-/archive/$commit/aports-$commit.tar.gz?path=main/$origin"
    curl --fail --location --retry 3 "$url" -o /tmp/nexo-aport.tar.gz
    tar -xzf /tmp/nexo-aport.tar.gz -C "$directory" --strip-components=3
    (
        cd "$directory"
        actual=$(sh -c '. ./APKBUILD; printf "%s-r%s" "$pkgver" "$pkgrel"')
        test "$actual" = "$version"
        abuild -F -P "$destination/alpine" verify srcpkg
    )
    printf '%s\t%s\t%s\n' "$origin" "$version" "$url" >> "$destination/alpine-source-urls.tsv"
done < "$destination/alpine-sources.tsv"

cd "$destination/alpine/src"
sha256sum ./* > "$destination/alpine-SHA256SUMS"
