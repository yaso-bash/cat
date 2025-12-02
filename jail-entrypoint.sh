#! /bin/sh

cp /chal_config.cfg /tmp/nsjail.cfg
sed -i "s/REDACTED/${DYN_FLAG}/" /tmp/nsjail.cfg
/jail/nsjail --config /tmp/nsjail.cfg --disable_clone_newnet
