# Local, no-cost hourly TV playout. Loaded by the principal Mac control panel.
use strict; use warnings; use utf8;
use POSIX qw(:sys_wait_h strftime);
use JSON::PP qw(decode_json encode_json);
use Encode qw(encode);
use Digest::SHA qw(sha256_hex);
use Time::HiRes qw(sleep time);
use File::Basename qw(dirname);
my %HOURLY_TEXT_FILTER;
sub hourly_has_drawtext {my($ff)=@_;return $HOURLY_TEXT_FILTER{$ff} if exists $HOURLY_TEXT_FILTER{$ff};my $ok=0;open my $f,'-|',$ff,'-hide_banner','-filters' or return 0;while(<$f>){$ok=1 if /^\s*[TSC.]{3}\s+drawtext\s/}close $f;return $HOURLY_TEXT_FILTER{$ff}=$ok?1:0}
my $HOURLY_ROOT='https://raw.githubusercontent.com/mhzpgv7cy9-ops/Kayal-o-lu-/tv-hourly';
sub hourly_bytes {my($p)=@_;open my $f,'<:raw',$p or return;local $/;my $v=<$f>;close $f;return $v}
sub hourly_write {my($p,$v)=@_;open my $f,'>:raw',"$p.part" or die 'write';print $f $v;close $f or die 'close';rename "$p.part",$p or die 'rename'}
sub hourly_text {my($s,$max)=@_;return unless defined($s)&&!ref($s)&&length($s)>0&&length($s)<=$max&&$s!~/[\x00-\x1f\x7f]/;return $s}
sub hourly_parse {
 my($raw)=@_;return unless defined $raw&&length($raw)<=65536;
 my $d=eval {decode_json($raw)};return unless ref($d) eq 'HASH'&&($d->{version}//0)==1&&($d->{edition}//'')=~/^20\d\d-\d\d-\d\dT\d\d:\d\d:00\+03:00$/&&($d->{status}//'')=~/^(verified|no-new)$/&&ref($d->{headlines}) eq 'ARRAY'&&@{$d->{headlines}}>=1&&@{$d->{headlines}}<=5;
 for my $h(@{$d->{headlines}}){return unless ref($h) eq 'HASH'&&hourly_text($h->{category},24)&&hourly_text($h->{title},85)&&hourly_text($h->{body},220)&&hourly_text($h->{source},55)&&($h->{url}//'')=~m{^https://[A-Za-z0-9.-]+(?:/[^\s<>]{0,500})?$}}
 for my $kind(qw(programme documentary)){my $v=$d->{$kind};next unless $v;delete $d->{$kind} unless ref($v) eq 'HASH'&&($v->{sha256}//'')=~/^[0-9a-f]{64}$/&&($v->{seconds}//'')=~/^\d{1,3}$/&&$v->{seconds}>=5&&$v->{seconds}<=300&&hourly_text($v->{title},85)&&($v->{license}//'')=~/^(CC0-1\.0|CC-BY-4\.0|CC-BY-SA-4\.0|Public Domain)$/}
 for my $h (@{$d->{headlines}}){my $q=$h->{original};delete $h->{original} if $q&&!(ref($q) eq 'HASH'&&hourly_text($q->{text},160)&&($q->{lang}//'')=~/^(en_US|en_GB|de_DE|fr_FR|it_IT|es_ES|pt_BR)$/)}
 return $d
}
sub hourly_font {for my $f('/System/Library/Fonts/Supplemental/Arial.ttf','/Library/Fonts/Arial.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'){return $f if -f $f}return}
sub hourly_wrap {my($s,$max)=@_;my @out;my $line='';for(split /\s+/,$s){if(length($line)&&length($line)+1+length($_)>$max){push @out,$line;$line=''}$line.=($line?' ':'').$_}push @out,$line if length($line);return join("\n",@out)}
sub hourly_voice {
 my($locale)=@_;$locale||='tr_TR';return unless $^O eq 'darwin'&&-x '/usr/bin/say';
 open my $f,'-|','/usr/bin/say','-v','?' or return;my @lang;while(<$f>){push @lang,$1 if /^(.*?)\s+\Q$locale\E\s+#/}close $f;
 return (grep {/Yelda|Premium|Enhanced/i} @lang)[0] // $lang[0]
}
sub hourly_duration {
 my($ff,$file)=@_;my $r=0;
 # ffmpeg's local media inspector; no URL, shell expansion or user-controlled options.
 my $pid=open my $f,'-|';return 0 unless defined $pid;
 if(!$pid){open STDERR,'>&',\*STDOUT;exec($ff,'-hide_banner','-i',$file);exit 1}
 while(<$f>){$r=$1*3600+$2*60+$3 if /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/}close $f;return $r;
}
sub hourly_cmd {system(@_)==0 or die 'media command failed'}
sub hourly_card {
 my($ff,$font,$h,$edition,$voice,$i)=@_;
 my $prefix="hourly-card-$i";my $audio="$prefix.aiff";my $out="$prefix.mp4";
 hourly_write("$prefix-cat.txt",encode('UTF-8',$h->{category}.'  •  SAATLİK SPOR BÜLTENİ'));
 hourly_write("$prefix-title.txt",encode('UTF-8',hourly_wrap($h->{title},42)));
 hourly_write("$prefix-body.txt",encode('UTF-8',hourly_wrap($h->{body},57)));
 hourly_write("$prefix-source.txt",encode('UTF-8',"Kaynak: ".$h->{source}."  |  ".substr($edition,0,10)." • ".substr($edition,11,5)." TSİ"));
 my @audio=('-f','lavfi','-i','anullsrc=r=48000:cl=stereo');my $seconds=int((length($h->{title})+length($h->{body}))/16+5);$seconds=14 if $seconds<14;$seconds=28 if $seconds>28;
 if($voice){hourly_write("$prefix-say.txt",encode('UTF-8',$h->{body}.($h->{body}=~/[.!?]$/?'':'.')));unlink $audio;if(system('/usr/bin/say','-v',$voice,'-r','150','-f',"$prefix-say.txt",'-o',$audio)==0&&-s $audio){if(my $q=$h->{original}){my $foreign=hourly_voice($q->{lang});if($foreign){my $foreignAudio="$prefix-original.aiff";hourly_write("$prefix-original.txt",encode('UTF-8',$q->{text}));if(system('/usr/bin/say','-v',$foreign,'-r','150','-f',"$prefix-original.txt",'-o',$foreignAudio)==0&&-s $foreignAudio){eval{hourly_cmd($ff,'-nostdin','-loglevel','error','-y','-i',$audio,'-i',$foreignAudio,'-filter_complex','[0:a]aresample=48000,aformat=channel_layouts=mono[a];[1:a]aresample=48000,aformat=channel_layouts=mono[b];[a][b]concat=n=2:v=0:a=1[out]','-map','[out]','-c:a','pcm_s16be',"$prefix-mixed.aiff");rename "$prefix-mixed.aiff",$audio};}}}my $duration=hourly_duration($ff,$audio);if($duration>0&&$duration<=60){@audio=('-i',$audio);$seconds=int($duration+2.99)}}}
 my $vf="drawbox=x=0:y=0:w=1280:h=100:color=0x96172a:t=fill,drawbox=x=56:y=137:w=1168:h=4:color=0xffc72c:t=fill";
 $vf.=",drawtext=fontfile='$font':textfile=$prefix-cat.txt:expansion=none:fontcolor=white:fontsize=27:x=55:y=36";
 $vf.=",drawtext=fontfile='$font':textfile=$prefix-title.txt:expansion=none:fontcolor=0xffd131:fontsize=43:line_spacing=12:x=60:y=168";
 $vf.=",drawtext=fontfile='$font':textfile=$prefix-body.txt:expansion=none:fontcolor=white:fontsize=31:line_spacing=14:x=60:y=340";
 $vf.=",drawtext=fontfile='$font':textfile=$prefix-source.txt:expansion=none:fontcolor=0xd1d3db:fontsize=19:x=60:y=630";
 my @in=('-f','lavfi','-i','color=c=0x151824:s=1280x720:r=30',@audio,'-i','ks-tv-playout-logo.png');
 my $graph="[0:v]${vf}[base];[2:v]scale=84:-1[wm];[base][wm]overlay=W-w-20:12:format=yuv420[out]";
 hourly_cmd($ff,'-nostdin','-hide_banner','-loglevel','error','-y','-filter_complex_threads','1',@in,'-filter_complex',$graph,'-map','[out]','-map','1:a:0','-af','aresample=48000,apad','-c:v','libx264','-preset','ultrafast','-threads','2','-pix_fmt','yuv420p','-r','30','-g','60','-keyint_min','60','-sc_threshold','0','-b:v','1300k','-maxrate','1800k','-bufsize','3600k','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-t',$seconds,'-movflags','+faststart',$out);
 return [$out,$seconds]
}
sub hourly_render {
 my($ff,$d)=@_;my $font=hourly_font() or die 'font unavailable';my $voice=hourly_voice();my @cards;my $i=0;my $total=0;
 for my $h(@{$d->{headlines}}){my $c=hourly_card($ff,$font,$h,$d->{edition},$voice,$i++);push @cards,$c;$total+=$c->[1]}
 my $list=join('',map{"file '$_->[0]'\nduration $_->[1]\n"} @cards);
 hourly_write('hourly-cards.txt',$list);
 my $file='hourly-'.substr(sha256_hex(encode_json($d)),0,20).'.mp4';
 hourly_cmd($ff,'-nostdin','-hide_banner','-loglevel','error','-y','-f','concat','-safe','1','-i','hourly-cards.txt','-map','0:v:0','-map','0:a:0','-c:v','copy','-af','aresample=async=1:first_pts=0','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-t',$total,'-movflags','+faststart','-f','mp4',"$file.part");
 rename "$file.part",$file or die 'news publish';
 return {edition=>$d->{edition},file=>$file,seconds=>$total,voice=>$voice?'tr_TR':'text-only'}
}
sub hourly_ticker {my($d)=@_;my $date=substr($d->{edition},0,10).' '.substr($d->{edition},11,5).' TSİ';my $prefix=$d->{status} eq 'no-new'?'KONTROL / ARŞİV':'SPOR HABERLERİ';return "$prefix $date  •  ".join("   •   ",map{$_->{category}.' | '.$_->{title}.' ('.$_->{source}.')'} @{$d->{headlines}})}
# Source asset is immutable by digest; normalize resolution/audio before inserting it into the continuous RTMP stream.
sub hourly_prepared_media {
 my($ff,$kind,$v)=@_;return unless $kind=~/^(programme|documentary)$/&&ref($v) eq 'HASH'&&($v->{sha256}//'')=~/^[a-f0-9]{64}$/;
 my $base=($kind eq 'programme'?'hourly':'documentary').'-'.substr($v->{sha256},0,20);my $out="$base.mp4";my $raw="$base.source";
 unless(-s $out){
  if(!-s $raw||hourly_file_sha($raw) ne $v->{sha256}){
   unlink "$raw.part";my $url="$HOURLY_ROOT/tv-$kind.mp4?sha=".$v->{sha256};
   return unless system('/usr/bin/curl','--fail','--silent','--show-error','--proto','=https','--connect-timeout','10','--max-time','90','--max-filesize','20000000','--output',"$raw.part",$url)==0;
   if(hourly_file_sha("$raw.part") ne $v->{sha256}){unlink "$raw.part";return}rename "$raw.part",$raw or return;
  }
  my $ok=eval {hourly_cmd($ff,'-nostdin','-hide_banner','-loglevel','error','-y','-threads','2','-i',$raw,'-i','ks-tv-playout-logo.png','-filter_complex_threads','1','-filter_complex','[0:v]scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1[base];[1:v]scale=84:-1[logo];[base][logo]overlay=W-w-20:12:format=yuv420[out]','-map','[out]','-map','0:a:0','-af','aresample=48000,apad','-t',$v->{seconds},'-c:v','libx264','-preset','ultrafast','-threads','2','-pix_fmt','yuv420p','-r','30','-g','60','-keyint_min','60','-sc_threshold','0','-b:v','1300k','-maxrate','1800k','-bufsize','3600k','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','-movflags','+faststart','-f','mp4',"$out.part"); rename "$out.part",$out or die 'normalize';1};
  return unless $ok;unlink $raw;
 }
 return unless -s $out;return {file=>$out,seconds=>0+$v->{seconds},title=>$v->{title}};
}
sub hourly_update_once {
 my($ff,$raw)=@_;
 unless(defined $raw){unlink 'hourly-feed.part';my $url="$HOURLY_ROOT/tv-feed.json?t=".int(time()/60);return unless system('/usr/bin/curl','--fail','--silent','--show-error','--proto','=https','--connect-timeout','10','--max-time','20','--max-filesize','65536','--output','hourly-feed.part',$url)==0;$raw=hourly_bytes('hourly-feed.part')}
 my $d=hourly_parse($raw) or return;
 my $last=eval {decode_json(hourly_bytes('hourly-ready.json')//'{}')};
 # Last valid bulletin remains available when the network or source is unavailable.
 return if ref($last) eq 'HASH'&&(($last->{edition}//'') gt $d->{edition}||(($last->{edition}//'') eq $d->{edition}&&($last->{feedHash}//'') eq sha256_hex($raw)))&&-s ($last->{file}//'');
 hourly_write('live-ticker.txt',encode('UTF-8',hourly_ticker($d)));
 my $ready;
 if(hourly_has_drawtext($ff)&&hourly_font()){ $ready=eval{hourly_render($ff,$d)}; }
 if(!$ready&&$d->{programme}){my $v=hourly_prepared_media($ff,'programme',$d->{programme});$ready={%$v,edition=>$d->{edition},voice=>'prepared-programme'} if $v;}
 if(!$ready&&ref($last) eq 'HASH'&&-s($last->{file}//'')){$ready={%$last};}
 # Keep dated source metadata on a failed conversion; never advertise stale footage as a newly rendered bulletin.
 hourly_write('hourly-feed.json',$raw);
 my $doc=$d->{documentary}?hourly_prepared_media($ff,'documentary',$d->{documentary}):undef;
 if(!$ready&&$doc){$ready={file=>$doc->{file},seconds=>$doc->{seconds},title=>$doc->{title},edition=>$d->{edition},voice=>'prepared-documentary'};}
 return unless $ready;
 $ready->{feedHash}=sha256_hex($raw);$ready->{documentary}=$doc if $doc&&$doc->{file} ne $ready->{file};
 hourly_write('hourly-ready.json',encode_json($ready));
 # Bounded local cache; do not touch recently queued media.
 for my $f(glob('hourly-*.mp4'),glob('documentary-*.mp4')){next if $f eq $ready->{file}||($ready->{documentary}&&$f eq $ready->{documentary}->{file});unlink $f if -M $f>2}
 return $ready
}
sub hourly_updater {
 my($ff)=@_;eval{setpriority(0,0,12)};while(1){eval{hourly_update_once($ff)};sleep 60}
}
sub hourly_file_sha {my($p)=@_;open my $f,'<:raw',$p or return '';my $d=Digest::SHA->new(256);$d->addfile($f);close $f;return $d->hexdigest}
sub hourly_extra_asset {
 my($ff,$kind,$v)=@_;return unless ref($v) eq 'HASH'&&hourly_text($v->{title},85)&&($v->{sha256}//'')=~/^[0-9a-f]{64}$/&&($v->{seconds}//'')=~/^\d{1,4}$/;
 my($url,$max,$silent);
 if($kind eq 'feature'){
  return unless hourly_has_drawtext($ff)&&hourly_font(); # no uncaptioned silent feature fallback
  return unless ($v->{license}//'') eq 'Public Domain'&&$v->{silent}&&$v->{seconds}>300&&$v->{seconds}<=7200&&($v->{bytes}//0)>0&&$v->{bytes}<=150000000&&($v->{url}//'')=~m{^https://upload\.wikimedia\.org/wikipedia/commons/(?:transcoded/)?[a-f0-9]/[a-f0-9]{2}/[A-Za-z0-9_%().-]+(?:/[A-Za-z0-9_%().-]+)?\.webm$}i;
  ($url,$max,$silent)=($v->{url},150000000,1);
 }else{
  return unless ($v->{license}//'') eq 'Club-owned'&&$v->{seconds}>=5&&$v->{seconds}<=300;
  ($url,$max,$silent)=("$HOURLY_ROOT/tv-highlight.mp4?sha=".$v->{sha256},20000000,0);
 }
 my $base=$kind.'-'.substr($v->{sha256},0,20);my $out="$base.mp4";
 unless(-s $out){
  my $raw="$base.source";unlink "$raw.part";
  if(!-s $raw||hourly_file_sha($raw) ne $v->{sha256}){
   return unless system('/usr/bin/curl','--fail','--silent','--show-error','--proto','=https','--connect-timeout','10','--max-time','900','--max-filesize',$max,'--output',"$raw.part",$url)==0;
   if(hourly_file_sha("$raw.part") ne $v->{sha256}){unlink "$raw.part";return}rename "$raw.part",$raw or return;
  }
  my @inputs=('-i',$raw);push @inputs,('-f','lavfi','-i','anullsrc=r=48000:cl=stereo') if $silent;
  my $font=hourly_font();my $vf='scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1';
  if($silent){hourly_write("$base-credit.txt",encode('UTF-8',$v->{title}.'  |  '.($v->{creator}//'Wikimedia Commons').'  |  KAMU MALI • Orijinal sessiz film'));$vf.=",drawbox=x=0:y=630:w=1280:h=44:color=0x111827:t=fill,drawtext=fontfile='$font':textfile=$base-credit.txt:expansion=none:fontcolor=white:fontsize=20:x=20:y=642"}
  eval{hourly_cmd($ff,'-nostdin','-hide_banner','-loglevel','error','-y','-threads','2',@inputs,'-map','0:v:0','-map',($silent?'1:a:0':'0:a:0'),'-vf',$vf,'-af',($silent?'aresample=48000':'highpass=f=65,lowpass=f=10000,alimiter=limit=0.79:level=false,aresample=48000'),'-t',$v->{seconds},'-c:v','libx264','-preset','ultrafast','-threads','2','-pix_fmt','yuv420p','-r','30','-g','60','-keyint_min','60','-sc_threshold','0','-b:v','1000k','-maxrate','1500k','-bufsize','3000k','-c:a','aac','-ar','48000','-ac','2','-b:a','128k','-movflags','+faststart','-f','mp4',"$out.part");rename "$out.part",$out or die 'extra output';};
  unlink $raw if -s $out;
 }
 return unless -s $out;
 return {file=>$out,seconds=>0+$v->{seconds},title=>$v->{title}};
}
sub hourly_extra_updater {
 my($ff)=@_;eval{setpriority(0,0,15)};while(1){
  eval{my $d=hourly_parse(hourly_bytes('hourly-feed.json'));if($d){my $ready={};for my $kind(qw(highlight feature)){my $v=$d->{$kind};next unless $v;my $a=hourly_extra_asset($ff,$kind,$v);if($a){$ready->{$kind}=$a;hourly_write('extra-ready.json',encode_json($ready))}}}};
  sleep 60;
 }
}

sub hourly_archive_parts {
 my $raw=hourly_bytes('archive-parts.json');my $list=eval {decode_json($raw//'[]')};die 'Arşiv yeniden hazırlanmalı' unless ref($list) eq 'ARRAY'&&@$list>=1&&@$list<=50;
 for(@$list){die 'Arşiv dosyası eksik' unless ref($_) eq 'ARRAY'&&($_->[0]//'')=~/^part-\d\d\.mp4$/&&($_->[1]//'')=~/^\d+$/&&$_->[1]>0&&$_->[1]<=1800&&-s $_->[0]}
 return $list
}
sub hourly_remux {
 my($ff,$file,$offset,$duration)=@_;
 return system($ff,'-nostdin','-hide_banner','-loglevel','error','-i',$file,'-map','0:v:0','-map','0:a:0','-c','copy','-t',$duration,'-bsf:v','h264_mp4toannexb','-mpegts_flags','+resend_headers+initial_discontinuity','-muxdelay','0','-muxpreload','0','-output_ts_offset',sprintf('%.3f',$offset),'-f','mpegts','pipe:1')==0
}
sub hourly_read_ready {
 my $x=eval {decode_json(hourly_bytes('hourly-ready.json')//'{}')};return unless ref($x) eq 'HASH'&&($x->{file}//'')=~/^(?:hourly|documentary)-[a-f0-9]{20}\.mp4$/&&($x->{seconds}//'')=~/^\d+$/&&$x->{seconds}>0&&$x->{seconds}<=300&&-s $x->{file};return $x
}
sub hourly_writer {
 my($ff,$parts,$limit)=@_;my $offset=0;my $i=0;my $seen='';my $docseen='';my %extraSeen;my @queue;
 while(!$limit||$offset<$limit){
   if(!@queue){my $fresh=hourly_read_ready();if($fresh&&$fresh->{file} ne $seen){$seen=$fresh->{file};push @queue,[$fresh->{file},$fresh->{seconds}];}
     if($fresh){my $d=$fresh->{documentary};if(ref($d) eq 'HASH'&&($d->{file}//'')=~/^documentary-[a-f0-9]{20}\.mp4$/&&($d->{seconds}//'')=~/^\d+$/&&$d->{seconds}>0&&$d->{seconds}<=300&&$docseen ne $d->{file}&&-s $d->{file}){$docseen=$d->{file};push @queue,[$d->{file},$d->{seconds}]}}
     my $extras=eval{decode_json(hourly_bytes('extra-ready.json')//'{}')};
     if(ref($extras) eq 'HASH'){for my $kind(qw(highlight feature)){my $e=$extras->{$kind};next unless ref($e) eq 'HASH'&&($e->{file}//'')=~/^\Q$kind\E-[a-f0-9]{20}\.mp4$/&&($e->{seconds}//'')=~/^\d+$/&&$e->{seconds}>=5&&$e->{seconds}<=7200&&!$extraSeen{$e->{file}}&&-s $e->{file};$extraSeen{$e->{file}}=1;push @queue,[$e->{file},$e->{seconds}]}}
     push @queue,$parts->[$i++ % @$parts];}
   my($file,$duration)=@{shift @queue};$duration=$limit-$offset if $limit&&$offset+$duration>$limit;
   die 'program packet error' unless hourly_remux($ff,$file,$offset,$duration);
   $offset+=$duration+0.04;
 }
}
sub hourly_stream_worker {
 my($ff,$progress,$target,$ca,$limit,$simulation,$tls)=@_;my $parts=hourly_archive_parts();my $font=hourly_font();my $native_text=$font&&hourly_has_drawtext($ff);
 my $video_filter='scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1';
 $video_filter.=",drawbox=x=0:y=675:w=1280:h=45:color=0x9d132a:t=fill,drawtext=fontfile='$font':textfile=live-ticker.txt:reload=30:expansion=none:fontcolor=white:fontsize=23:y=686:x='w-mod(t*85,w+tw)'" if $native_text;
 hourly_write('live-ticker.txt',encode('UTF-8','ARŞİV  •  Kayalıoğluspor TV  •  Saatlik spor haberleri yükleniyor.')) unless -s 'live-ticker.txt';
 my $up=0;my $extra=0;if(!$simulation){$up=fork();die 'updater unavailable' unless defined $up;if(!$up){hourly_updater($ff);exit 0}$extra=fork();die 'extra updater unavailable' unless defined $extra;if(!$extra){hourly_extra_updater($ff);exit 0}}
 my @args=($ff,'-nostdin','-hide_banner','-loglevel','warning','-fflags','+genpts+discardcorrupt','-dts_delta_threshold','0.2');
 push @args,'-re' unless $simulation==1;
 push @args,'-f','mpegts','-i','pipe:0','-map','0:v:0','-map','0:a:0','-filter_threads','2','-vf',$video_filter,'-af','aresample=async=1:first_pts=0','-c:v','libx264','-preset','ultrafast','-threads','4','-pix_fmt','yuv420p','-r','30','-fps_mode','cfr','-b:v','1500k','-maxrate','1800k','-bufsize','3600k','-g','60','-keyint_min','60','-sc_threshold','0','-c:a','aac','-b:a','128k','-ar','48000','-ac','2';
 push @args,'-t',$limit if $limit;
 push @args,'-stats_period','5','-progress',$progress;
 if($simulation){push @args,'-y','-f','flv',$target}else{die 'KS_DIAG_OPTIONS' unless ref($tls) eq 'ARRAY';push @args,@$tls,'-f','flv','-flvflags','no_duration_filesize',$target}
 my $s=eval{
  open my $pipe,'|-',@args or die 'encoder start';
  my $writer=fork();die 'writer failed' unless defined $writer;
  if(!$writer){$SIG{PIPE}='DEFAULT';$SIG{TERM}='DEFAULT';open STDOUT,'>&',$pipe or die 'pipe connect';close $pipe;eval{hourly_writer($ff,$parts,$limit)};exit($@?1:0)}
  # Parent closes pipe after writer exits; consumer is a single connection for all programmes.
  waitpid($writer,0);my $writer_ok=($?==0);my $encoder_ok=close $pipe;
  die 'encoder stopped' unless $writer_ok&&$encoder_ok;1
 };
 if($up){kill 'TERM',$up;waitpid($up,0)}if($extra){kill 'TERM',$extra;waitpid($extra,0)}
 die 'hourly stream stopped' unless $s;
}
1;
