#!/bin/sh
set -eu

destination=/usr/share/nexo/sources
mkdir -p "$destination/debian"

# Record installed versions before any build-only tools can change the inventory.
dpkg-query -W -f '${binary:Package}\t${Version}\t${source:Package}\t${source:Version}\n' \
    > "$destination/debian-packages.tsv"

# The base records its archive date here; current repositories also cover Nexo's
# ca-certificates/openssl installation. Keep signature and download hash checks.
sed 's/^Types: deb$/Types: deb-src/' /etc/apt/sources.list.d/debian.sources \
    > /etc/apt/sources.list.d/nexo-live.sources
awk '
    /^# http.*snapshot/ { uri=$2 }
    /^Suites:/ { suites=substr($0,9) }
    /^Components:/ {
        if (uri == "") { exit 1 }
        print "Types: deb-src\nURIs: " uri "\nSuites: " suites
        print "Components: main\nCheck-Valid-Until: no"
        print "Signed-By: /usr/share/keyrings/debian-archive-keyring.gpg\n"
    }
' /etc/apt/sources.list.d/debian.sources > /etc/apt/sources.list.d/nexo-snapshot.sources
apt-get update -qq

cd "$destination/debian"
cut -f 3,4 ../debian-packages.tsv | sort -u > ../debian-sources.tsv
while read -r package version; do
    apt-get source --download-only --only-source "$package=$version"
done < ../debian-sources.tsv

# Include the full Debian source packages, including packaging and patches.
# This avoids maintaining a second, hand-classified OS license inventory.
sha256sum ./* > ../debian-SHA256SUMS
cp /etc/apt/sources.list.d/nexo-*.sources "$destination/"
rm /etc/apt/sources.list.d/nexo-live.sources /etc/apt/sources.list.d/nexo-snapshot.sources
rm -rf /var/lib/apt/lists/*
