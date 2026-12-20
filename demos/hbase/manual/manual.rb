exists 'course_meter'

create 'course_meter', {NAME => 'm', VERSIONS => 3}
put 'course_meter', 's01#202603010800', 'm:temp', '20', 1772352000000
put 'course_meter', 's01#202603010830', 'm:temp', '24', 1772353800000
put 'course_meter', 's01#202603010900', 'm:temp', '27', 1772355600000
put 'course_meter', 's02#202603010800', 'm:temp', '26', 1772352000000
scan 'course_meter', {STARTROW => 's01#202603010800', STOPROW => 's01#202603010900', COLUMNS => ['m:temp']}

put 'course_meter', 's01#202603010830', 'm:temp', '22', 1772353860000
get 'course_meter', 's01#202603010830', {COLUMN => 'm:temp', VERSIONS => 2}

scan 'course_meter', {STARTROW => 's01#202603010800', STOPROW => 's01#202603010900', COLUMNS => ['m:temp']}
