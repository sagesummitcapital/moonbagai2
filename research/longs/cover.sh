for sd in long short; do for rg in down/low chop/high chop/low up/high up/low; do n=${rg/\//_}
DD=old QA=1 NW=5 SIDE=$sd RG=$rg OUT=c_${sd}_${n}_old.json node scan.js & QA=1 NW=5 SIDE=$sd RG=$rg OUT=c_${sd}_${n}_new.json node scan.js; wait; done; done
