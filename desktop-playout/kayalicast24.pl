#!/usr/bin/perl
use strict; use warnings; use utf8;
use IO::Socket::INET; use IO::Select; use Digest::SHA qw(sha256_hex); use POSIX qw(:sys_wait_h setsid strftime);
use File::Path qw(make_path); use File::Spec; use Encode qw(encode); use Time::HiRes qw(time sleep);
use Cwd qw(abs_path); use JSON::PP qw(decode_json encode_json);
use File::Basename qw(dirname);
my $SCRIPT=abs_path($0); require (dirname($SCRIPT)."/hourly-playout.pl");
my $BASE=shift @ARGV or die "Cache directory required\n";
umask 0077; make_path($BASE); chdir $BASE or die "Cache directory unavailable\n";
my $ORIGIN='https://kayaliogluspor.vercel.app';
my $PORT=18756; my $HOST="127.0.0.1:$PORT";
my @CLIPS;
sub load_manifest {
 my($path)=@_;open my $f,'<:raw',$path or die "Program listesi eksik\n";local $/;my $raw=<$f>;close $f;die "Program listesi geçersiz\n" if length($raw)>65536;
 my $doc=decode_json($raw);die "Program listesi geçersiz\n" unless ref($doc) eq 'HASH' && ref($doc->{clips}) eq 'ARRAY' && @{$doc->{clips}}>=1 && @{$doc->{clips}}<=50;
 my %seen; @CLIPS=();for my $clip (@{$doc->{clips}}){die "Program listesi geçersiz\n" unless ref($clip) eq 'HASH' && ($clip->{name}//'')=~/^(?:ks-tv-[a-z0-9-]+|cast-news-bulletin)\.mp4$/ && ($clip->{sha256}//'')=~/^[a-f0-9]{64}$/ && ($clip->{seconds}//'')=~/^\d{1,4}$/ && $clip->{seconds}>=1 && $clip->{seconds}<=1800 && !$seen{$clip->{name}}++;
 push @CLIPS,[$clip->{name},$clip->{sha256},0+$clip->{seconds}];}
}
my $LOGO=['ks-tv-playout-logo.png','707ac8b5148bf006a84ef2f35215036cf790194154a39c841e466c9e5edbd0d8'];
my $MASTER="$BASE/tv-program-v1.mp4"; my $FF="$BASE/ffmpeg";
my $STATE='idle'; my $PID=0; my $START=0; my $MESSAGE='İlk kullanımda arşivi hazırla.'; my $QUIT=0;
my $PREP="$BASE/preparation.log"; my $PROGRESS="$BASE/progress.txt";my $DIAG="$BASE/stream-diagnostic.txt";
# Never store raw encoder stderr: FFmpeg may include the private RTMPS URL.
my %DIAG_TEXT=(starting=>'Bağlantı kuruluyor; Studio veri alana kadar yayın doğrulanmış değildir.',protocol=>'Bu FFmpeg sürümünde güvenli RTMPS/TLS protokolü bulunamadı.',options=>'FFmpeg güvenli aktarım seçeneğini desteklemiyor.',cert=>'TLS sertifikası doğrulanamadı; bilgisayarın tarih/saat ve sertifika deposunu kontrol et.',dns=>'YouTube sunucu adresi çözümlenemedi; internet / DNS bağlantısını kontrol et.',timeout=>'YouTube sunucusundan zamanında yanıt alınamadı.',network=>'YouTube sunucusuna bağlantı kurulamadı veya bağlantı kesildi.',rejected=>'YouTube akışı kabul etmedi; Studio’da RTMP etkinliğini ve doğru yayın anahtarını kontrol et.',handshake=>'YouTube ile güvenli yayın el sıkışması tamamlanamadı.',media=>'Yerel ses/görüntü dosyasında veya kodlayıcıda hata oluştu.',local=>'Yerel yayın işlemi başlatılamadı; arşivin ve FFmpeg’in hazır olduğunu kontrol et.',unknown=>'Aktarım tamamlanamadı; Studio ve internet bağlantısını kontrol et.');
my %DIAG_RANK=(starting=>0,unknown=>1,local=>2,media=>3,network=>4,handshake=>5,timeout=>6,dns=>7,rejected=>8,options=>9,cert=>10,protocol=>11);
sub stream_error_code {my($line)=@_;if($line=~/KS_DIAG_([A-Z]+)\b/){my $k=lc $1;return $k if exists $DIAG_TEXT{$k}}return 'protocol' if $line=~/KS_DIAG_PROTOCOL|protocol not found|unknown protocol|unsupported protocol/i;return 'options' if $line=~/KS_DIAG_OPTIONS|unrecognized option|option .* not found|unknown option|error parsing .*options/i;return 'cert' if $line=~/KS_DIAG_CERT|certificate|cert verify|CA file|trust anchor|peer verification|TLS\/SSL session: -(?:9807|9812|9813|9814|9815|9843)\b/i;return 'dns' if $line=~/getaddrinfo|resolve.*host|name or service not known|nodename nor servname|could not resolve/i;return 'timeout' if $line=~/timed? out|timeout|operation timed out/i;return 'rejected' if $line=~/NetStream\.Publish\.(?:BadName|Denied|Failed|Rejected)|authentication|unauthorized|forbidden|access denied|server returned (?:401|403)|invalid stream key|publish rejected|already publishing/i;return 'handshake' if $line=~/handshake|TLS alert|SSL connect|TLS connection|SSL error|negotiate TLS\/SSL session/i;return 'network' if $line=~/connection refused|connection reset|broken pipe|network is unreachable|no route to host|error opening output|input\/output error|connection .*failed/i;return 'media' if $line=~/filter not found|no such filter|invalid data found|error while opening encoder|could not find codec|stream map .*matches no streams|program packet error/i;return 'local' if $line=~/KS_DIAG_LOCAL|exec failed|permission denied|not executable|CA unavailable/i;return 'unknown' if $line=~/error|fail|unable|cannot|başarısız/i;return}
sub record_diag {my($code)=@_;return unless exists $DIAG_TEXT{$code};my $tmp="$DIAG.$$";open my $f,'>:raw',$tmp or return;print $f $code."\n";close $f or return;rename $tmp,$DIAG;}
sub current_diag {my $code=hourly_bytes($DIAG)//'';$code=~s/\s+\z//;return exists $DIAG_TEXT{$code}?$code:''}
sub stream_log_reader {my($read)=@_;my $best='starting';my $buf='';while(1){my $n=sysread($read,my $piece,4096);last unless $n;$buf.=$piece;while($buf=~s/^(.*?)[\r\n]+//s){my $code=stream_error_code($1);if($code&&$DIAG_RANK{$code}>$DIAG_RANK{$best}){$best=$code;record_diag($best)}}if(length($buf)>16384){my $code=stream_error_code($buf);if($code&&$DIAG_RANK{$code}>$DIAG_RANK{$best}){$best=$code;record_diag($best)}$buf=''}}my $code=stream_error_code($buf);if($code&&$DIAG_RANK{$code}>$DIAG_RANK{$best}){record_diag($code)}close $read;}
sub stream_logging {pipe(my $read,my $write) or die 'KS_DIAG_LOCAL';my $logger=fork();die 'KS_DIAG_LOCAL' unless defined $logger;if(!$logger){close $write;open STDOUT,'>','/dev/null';open STDERR,'>','/dev/null';eval{stream_log_reader($read)};exit 0}close $read;open STDOUT,'>&',$write or die 'KS_DIAG_LOCAL';open STDERR,'>&',$write or die 'KS_DIAG_LOCAL';close $write;}
sub encoder_info {my($ff,@args)=@_;my $r='';open my $f,'-|',$ff,'-hide_banner',@args or return '';while(<$f>){$r.=$_ if length($r)<200000}close $f or return '';return $r}
# This exact pinned Intel FFmpeg uses Apple's SecureTransport and verifies the hostname itself; avoid overriding native trust anchors with a stale PEM file.
sub native_apple_tls {my($ff)=@_;return $^O eq 'darwin'&&digestfile($ff) eq 'ebdddc936f61e14049a2d4b549a412b8a40deeff6540e58a9f2a2da9e6b18894'}
sub stream_tls_args {my($ff)=@_;my $p=encoder_info($ff,'-protocols');my($output)=$p=~/^Output:\s*\n(.*)\z/ms;die 'KS_DIAG_PROTOCOL' unless defined($output)&&$output=~/^\s+rtmps\s*$/m;my $tls=encoder_info($ff,'-h','protocol=tls');die 'KS_DIAG_OPTIONS' unless $tls=~/^\s*-tls_verify\s/m;return ('-rw_timeout','15000000','-tls_verify','1') if native_apple_tls($ff);die 'KS_DIAG_OPTIONS' unless $tls=~/^\s*-ca_file\s/m;my @ca=grep {-f $_&&-r $_&&-s $_} ('/etc/ssl/cert.pem','/etc/ssl/certs/ca-certificates.crt');die 'KS_DIAG_CERT' unless @ca;my @args=('-rw_timeout','15000000','-tls_verify','1','-ca_file',$ca[0]);push @args,('-verifyhost','a.rtmps.youtube.com') if $tls=~/^\s*-verifyhost\s/m;return @args}

sub digestfile {my($p)=@_; return '' unless -f $p; open my $fh,'<:raw',$p or return ''; my $d=Digest::SHA->new(256); $d->addfile($fh); close $fh; return $d->hexdigest}
sub cmd {system(@_)==0 or die "Komut tamamlanamadı\n"}
sub verified_download {
 my($url,$dest,$hash)=@_; return if digestfile($dest) eq $hash;
 unlink "$dest.part";cmd('/usr/bin/curl','--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https','--connect-timeout','15','--max-time','300','--retry','2','--output',"$dest.part",$url);
 if(digestfile("$dest.part") ne $hash){unlink "$dest.part";die "Dosya doğrulaması başarısız\n"} rename "$dest.part",$dest or die "Dosya taşınamadı\n";
}
sub find_ffmpeg {
 for my $path ('/opt/homebrew/bin/ffmpeg','/usr/local/bin/ffmpeg','/usr/bin/ffmpeg'){return $path if -x $path}
 return $FF if -x $FF && digestfile($FF)=~/^(a90e3db6a3fd35f6074b013f948b1aa45b31c6375489d39e572bea3f18336584|ebdddc936f61e14049a2d4b549a412b8a40deeff6540e58a9f2a2da9e6b18894)$/;
 die "FFmpeg bulunamadı\n" if $^O ne 'darwin'; chomp(my $arch=`/usr/bin/uname -m`);
 my %b=('arm64'=>'a90e3db6a3fd35f6074b013f948b1aa45b31c6375489d39e572bea3f18336584','x86_64'=>'ebdddc936f61e14049a2d4b549a412b8a40deeff6540e58a9f2a2da9e6b18894');
 die "Desteklenmeyen Mac mimarisi\n" unless exists $b{$arch}; my $asset=$arch eq 'arm64'?'arm64':'x64';
 verified_download("https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/ffmpeg-darwin-$asset",$FF,$b{$arch});
 chmod 0700,$FF or die "FFmpeg dosyası açılamadı\n"; return $FF;
}
sub render_master {
 my($ff,$limit)=@_;my $font;for my $p ('/System/Library/Fonts/Supplemental/Arial.ttf','/Library/Fonts/Arial.ttf','/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'){if(-f $p){$font=$p;last}}
 my $native_text=$font&&hourly_has_drawtext($ff);
 if($native_text){open my $t,'>:encoding(UTF-8)',"$BASE/ticker.txt" or die "Alt yazı hazırlanamadı\n";print $t "ARŞİV BÜLTENİ  •  Kayalıoğluspor TV  •  Dünya, Türkiye ve Manisa spor gündemi  •  Maç özetleri ve futbol dosyaları  •  Kaynaklar: kayaliogluspor.vercel.app";close $t;}
 open my $list,'>:raw',"$BASE/playlist.txt" or die "Oynatma listesi açılamadı\n";
 my $index=0;my $total=0;my @parts;
 for my $clip (@CLIPS){my($name,$hash,$length)=@$clip;last if $limit&&$total>=$limit;my $duration=$limit?($limit-$total<$length?$limit-$total:$length):$length;$total+=$duration;
 my $out=sprintf('part-%02d.mp4',$index++);my $layout=$native_text?'scale=1248:648:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1280:720:16:12:color=0x131722':'scale=1280:720:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=0x131722';my $graph="[0:v]${layout},setsar=1,fps=30,format=yuv420p,setpts=N/(30*TB),tpad=stop_mode=clone:stop_duration=2[base];[1:v]scale=84:-1[wm];[base][wm]overlay=W-w-20:18:format=yuv420,format=yuv420p[branded]";
 $graph.= $native_text ? ";[branded]drawbox=x=0:y=675:w=1280:h=45:color=0x9d132a:t=fill,drawtext=fontfile='$font':textfile=ticker.txt:fontcolor=white:fontsize=23:y=686:x='w-mod(t*85,w+tw)'[out]" : ';[branded]null[out]';
 cmd($ff,'-nostdin','-hide_banner','-loglevel','warning','-y','-filter_complex_threads','2','-i',"$BASE/$name",'-i',"$BASE/$LOGO->[0]",'-filter_complex',$graph,'-map','[out]','-map','0:a:0','-af','aresample=48000,asetpts=N/SR/TB,apad=pad_dur=2','-c:v','libx264','-preset','ultrafast','-threads','4','-pix_fmt','yuv420p','-r','30','-fps_mode','cfr','-b:v','1500k','-maxrate','1800k','-bufsize','3600k','-g','60','-keyint_min','60','-sc_threshold','0','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-t',$duration,'-movflags','+faststart',$out);
 print $list "file '$out'\nduration $duration\n";push @parts,[$out,$duration];
 }
 close $list;unlink "$MASTER.part";
 cmd($ff,'-nostdin','-hide_banner','-loglevel','warning','-y','-f','concat','-safe','1','-i','playlist.txt','-map','0:v:0','-map','0:a:0','-c:v','copy','-af','aresample=async=1:first_pts=0','-c:a','aac','-b:a','128k','-ar','48000','-ac','2','-t',$total,'-movflags','+faststart','-f','mp4',"$MASTER.part");
 rename "$MASTER.part",$MASTER or die "Program dosyası kaydedilemedi\n";hourly_write("archive-parts.json",encode_json(\@parts));
}
sub prepare {
 my $ff=find_ffmpeg();cmd('/usr/bin/curl','--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https','--connect-timeout','15','--max-time','30','--max-filesize','65536','--output','programmes.json.part',"$ORIGIN/media/ks-tv-playout-manifest.json");
 load_manifest('programmes.json.part');rename 'programmes.json.part','programmes.json' or die "Liste kaydedilemedi\n";
 for my $a (@CLIPS,$LOGO){verified_download("$ORIGIN/media/$a->[0]","$BASE/$a->[0]",$a->[1])}
 render_master($ff);
}
sub spawn_child {
 my($kind,$callback)=@_; my $pid=fork();die "İşlem başlatılamadı\n" unless defined $pid;
 if(!$pid){setsid();open STDIN,'<','/dev/null';open STDOUT,'>',($kind eq 'preparing'?$PREP:'/dev/null');open STDERR,'>&',\*STDOUT;eval {stream_logging() if $kind eq 'streaming';$callback->()};if($@){if($kind eq 'streaming'){my $code=stream_error_code($@)||'local';print STDERR 'KS_DIAG_'.uc($code)."\n";}else{print STDERR "İşlem başarısız.\n"}exit 1}exit 0}
 $PID=$pid;$STATE=$kind;$START=time();
}
sub refresh {
 if($PID){my $r=waitpid($PID,WNOHANG);if($r==$PID){my $ok=($?==0);my $prior=$STATE;$PID=0;$STATE='idle';record_diag('unknown') if !$ok&&$prior eq 'streaming'&&current_diag() eq 'starting';$MESSAGE=$prior eq 'preparing'?($ok?'Arşiv hazır. YouTube Studio’da gizli deneme yayını oluştur.':'Arşiv hazırlanamadı. İnternet ve Mac uyumluluğunu kontrol et.'):$prior eq 'stopping'?'Aktarım durduruldu. YouTube Studio kapanışını kontrol edin.':$ok?'24 saatlik aktarım tamamlandı. YouTube Studio kapanışını kontrol edin.':'Aktarım durdu. YouTube Studio ve internet bağlantısını kontrol edin.'}}
}
sub begin_stream {
 my($key,$mode,$stop24)=@_;unlink $PROGRESS;record_diag('starting');
 spawn_child('streaming',sub{
   my $ff=find_ffmpeg();my @tls=stream_tls_args($ff);
   if(($mode//'hourly') ne 'archive'){
     hourly_archive_parts();$ENV{KS_LOCAL_STREAM_KEY}=$key;
     my @args=($^X,$SCRIPT,$BASE,'--hourly-stream',($stop24?86400:0));
     if($^O eq 'darwin'){exec('/usr/bin/caffeinate','-d','-i','-s',@args)}else{exec(@args)}die 'KS_DIAG_LOCAL';
   }
   my @args=($ff,'-nostdin','-hide_banner','-loglevel','error','-stream_loop','-1','-re','-i',$MASTER,'-map','0:v:0','-map','0:a:0','-c','copy','-t','86400',@tls,'-stats_period','5','-progress',$PROGRESS,'-f','flv','-flvflags','no_duration_filesize',"rtmps://a.rtmps.youtube.com:443/live2/$key");
   if($^O eq 'darwin'){exec('/usr/bin/caffeinate','-d','-i','-s',@args)}else{exec(@args)}die 'KS_DIAG_LOCAL';
 });
}
sub stop_child {return unless $PID;kill 'TERM',-$PID;kill 'TERM',$PID;$STATE='stopping';$MESSAGE='Aktarım durduruluyor…';}
sub token {open my $f,'<:raw','/dev/urandom' or die;read($f,my $b,32)==32 or die;close $f;return unpack('H*',$b)}
my $TOKEN=token();
sub esc {my $s=shift // ''; $s=~s/&/&amp;/g;$s=~s/</&lt;/g;$s=~s/>/&gt;/g;$s=~s/"/&quot;/g;return $s}
sub decode_form {my($body)=@_;my %out;for(split /&/,$body,-1){my($key,$value)=split /=/,$_,2;return unless defined $value;for($key,$value){return if /%(?![0-9A-Fa-f]{2})/;tr/+/ /;s/%([0-9A-Fa-f]{2})/chr(hex($1))/eg}return if !length($key)||exists $out{$key};$out{$key}=$value}return \%out}
sub report {
 refresh();my $ready=(-f $MASTER && -s $MASTER>100000);my $running=$STATE eq 'streaming';my $busy=$STATE ne 'idle';my $elapsed=$busy?int(time()-$START):0;my $progress='';
 if($running&&open(my $f,'<',$PROGRESS)){my $t;while(<$f>){$t=$1 if /^out_time=([0-9:.]+)/}close $f;$progress=$t? "Gönderilen medya süresi: ".esc($t)." (YouTube canlı durumu Studio’dan doğrulanmalı).":'İlk veri hazırlanıyor.'}
 my $hourly=hourly_read_ready();my $fresh=$hourly?esc($hourly->{edition}).($hourly->{voice} eq 'tr_TR'?' · Türkçe sesli bülten':$hourly->{voice}=~/^prepared-/ ? ' · Hazır video (yayın içi tarih esas)':' · Yazılı bülten'):'İlk saatlik bülten yayından sonra hazırlanacak.';
 my $diag_code=current_diag();my $diag=$diag_code?esc($DIAG_TEXT{$diag_code}):'';$diag='' if !$running&&$diag_code eq 'starting';my $m=esc($MESSAGE);my $dis=$busy?' disabled':'';
 my $startdis=($busy||!$ready||!-s 'archive-parts.json')?' disabled':'';
 my $stopdis=$busy?'':' disabled';my $prepdis=$busy?' disabled':'';
 my $tok=esc($TOKEN);my $state_label=({idle=>'BEKLEMEDE',preparing=>'ARŞİV HAZIRLANIYOR',streaming=>'AKTARIM AÇIK',stopping=>'DURUYOR'}->{$STATE}||'BEKLEMEDE');
 return <<"HTML";
<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KayalıCast 24 Saat</title><style>body{margin:0;background:#10131b;color:#f4f5ff;font:16px system-ui}main{max-width:720px;margin:auto;padding:25px}header{border-bottom:4px solid #ffce30;padding:12px 0}section{background:#222736;border:1px solid #3b4253;padding:20px;margin:18px 0;border-radius:12px}a{color:#ffce30}button{background:#c41b35;color:white;border:0;border-radius:8px;font:inherit;font-weight:bold;padding:13px;margin:6px 0;cursor:pointer}button:disabled{opacity:.4;cursor:default}input[type=password]{display:block;width:94%;padding:12px;border-radius:7px;margin:8px 0;font:inherit}.badge{color:#ffce30;font-weight:bold}small{color:#bdc4d5}</style></head><body><main><header><h1>KayalıCast 24 Saat</h1><p>Kamerasız • Mikrofonsuz • Tarayıcıdan bağımsız yayın motoru</p></header><section><span class="badge">Durum: $state_label · $elapsed sn</span><p>$m</p><p>$progress</p><p>Bağlantı tanısı: $diag</p><p>Saatlik haber: $fresh. Yeni bülten, altyazı ve lisanslı arşiv bölümleri aktarım kesilmeden sıraya alınır. İlk güncellemede arşivi bir kez yeniden hazırla.</p><a href="/">Durumu yenile</a></section><section><h2>1. Program arşivi</h2><p>Videolar ve gerekiyorsa ücretsiz FFmpeg yayın motoru, doğrulanmış kaynaklardan bir kez indirilir. Kurulum tamamlanana kadar bekle.</p><form method="post" action="/prepare"><input type="hidden" name="token" value="$tok"><button$prepdis>Arşivi hazırla</button></form></section><section><h2>2. YouTube yayını</h2><p><a href="https://studio.youtube.com/channel/UC5hDAWoPiNP-qc9fmiwo7CA" target="_blank" rel="noopener">YouTube Studio</a> → Canlı yayın → Akış. Görünürlüğü önce gizli seç. Otomatik başlatma ve otomatik durdurmayı aç. Kayalıoğluspor TV yayın anahtarını kopyala. Anahtar yalnızca bu bilgisayardaki yayın motoruna verilir; buluta, uygulama sunucusuna veya sohbete gönderilmez.</p><form method="post" action="/start"><input type="hidden" name="token" value="$tok"><label>Yayın anahtarı<input type="password" name="key" required autocomplete="off" maxlength="128" pattern="[A-Za-z0-9_-]{8,128}"$startdis></label><label><input type="checkbox" name="confirm" value="yes" required$startdis> Doğru kanal ve yayın görünürlüğünü Studio’da kontrol ettim, 24 saatlik aktarımı başlatıyorum.</label><br><label>Yayın modu <select name="mode"$startdis><option value="hourly">Otomatik TV • saatlik haber</option><option value="archive">Sabit arşiv • 24 saat</option></select></label><br><label><input type="checkbox" name="stop24" value="yes"$startdis> 24 saat sonunda otomatik durdur (işaretlemezsen sen durdurana kadar sürer)</label><br><button$startdis>▶ 24 saatlik aktarımı başlat</button></form><form method="post" action="/stop"><input type="hidden" name="token" value="$tok"><button$stopdis>■ Durdur</button></form><small>Bu sürüm FFmpeg yazı filtresi yoksa da çalışır: mevcut grafikler, logo ve ses korunur; saatlik hazır video bülteni yayınlanır, hareketli altyazı bu cihazda geçici olarak görünmeyebilir. Yayın motoru ekranın ve Mac’in otomatik uykuya geçmesini engeller. Ekranı kilitlesen veya tarayıcıyı kapatsan da Mac çalıştığı sürece aktarım sürer. Mac’i adaptöre bağlı ve kapağı açık tut; bilgisayarı uyutma. YouTube Studio’da gerçek canlı durumu izle. Kamera/mikrofon kullanılmaz.</small></section><section><p><a href="https://kayaliogluspor.vercel.app/media/ks-tv-program-sources.txt" target="_blank" rel="noopener">Kaynaklar ve lisanslar</a> · <a href="https://kayaliogluspor.vercel.app/" target="_blank" rel="noopener">Kulüp uygulamasına dön</a></p><form method="post" action="/quit"><input type="hidden" name="token" value="$tok"><button$dis>Yayın motorunu kapat</button></form></section></main></body></html>
HTML
}
sub respond {my($s,$status,$type,$body,$location)=@_;$type.='; charset=utf-8' if $type eq 'text/plain';my $b=encode('UTF-8',$body);my %statusText=(200=>'OK',303=>'See Other',400=>'Bad Request',403=>'Forbidden',404=>'Not Found',409=>'Conflict');print $s "HTTP/1.1 $status $statusText{$status}\r\nContent-Type: $type\r\nContent-Length: ".length($b)."\r\nCache-Control: no-store\r\nReferrer-Policy: same-origin\r\nX-Frame-Options: DENY\r\nContent-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'\r\nConnection: close\r\n".($location?"Location: $location\r\n":'')."\r\n".$b}
sub serve {my($s)=@_;$s->autoflush(1);my $buf='';my $select=IO::Select->new($s);while(index($buf,"\r\n\r\n")<0){return unless $select->can_read(3);my $n=sysread($s,my $t,4096);return unless $n;$buf.=$t;return if length($buf)>16384}
 my($head,$body)=split /\r\n\r\n/,$buf,2;my @lines=split /\r\n/,$head;my($method,$path)=($lines[0]=~/^(GET|POST) (\/[^\s]*) HTTP\/1\.[01]$/);return respond($s,400,'text/plain','Geçersiz istek') unless $method;
 my %h;for(@lines[1..$#lines]){my($k,$v)=split /:\s*/,$_,2;return respond($s,400,'text/plain','Geçersiz başlık') unless defined($v)&&$k=~/^[A-Za-z0-9-]+$/;return respond($s,400,'text/plain','Tekrarlanan başlık') if exists $h{lc $k};$h{lc $k}=$v}
 return respond($s,403,'text/plain','Yalnızca bu bilgisayardan') unless ($h{host}//'') eq $HOST;
 if($method eq 'GET'){return respond($s,200,'text/plain','KayaliCast24-v4'."\n") if $path eq '/ping';return respond($s,200,'text/html; charset=utf-8',report()) if $path eq '/';return respond($s,404,'text/plain','Bulunamadı')}
 my $origin=$h{origin}//'';my $site=$h{'sec-fetch-site'}//'';
 # Same-origin forms may report Origin:null when the older page used no-referrer.
 # Never let a declared cross-site/same-site or foreign origin bypass Host + CSRF.
 my $origin_ok=($origin eq "http://$HOST"&&($site eq ''||$site eq 'same-origin'))||(($origin eq ''||$origin eq 'null')&&$site eq 'same-origin');
 return respond($s,403,'text/plain','Geçersiz kaynak') unless $origin_ok&&($h{'content-type'}//'') =~ m{^application/x-www-form-urlencoded(?:\s*;\s*charset\s*=\s*(?:utf-8|us-ascii))?$}i;
 return respond($s,400,'text/plain','Geçersiz veri') if exists $h{'transfer-encoding'};
 my $n=$h{'content-length'}//'0';return respond($s,400,'text/plain','Geçersiz veri') unless $n=~/^\d+$/&&$n>0&&$n<=4096;
 while(length($body)<$n){return unless $select->can_read(3);my $got=sysread($s,my $t,$n-length($body));return unless $got;$body.=$t}
 return respond($s,400,'text/plain','Geçersiz veri') unless length($body)==$n;
 my $form=decode_form($body);return respond($s,400,'text/plain','Geçersiz veri') unless $form;my %f=%$form;return respond($s,403,'text/plain','Geçersiz oturum') unless ($f{token}//'') eq $TOKEN;refresh();
 if($path eq '/prepare'){return respond($s,409,'text/plain','İşlem sürüyor') if $PID;$MESSAGE='Arşiv hazırlanıyor; bu birkaç dakika sürebilir.';spawn_child('preparing',\&prepare)}
 elsif($path eq '/start'){return respond($s,409,'text/plain','Önce arşivi hazırla veya devam eden aktarımı durdur') if $PID||!-s $MASTER;return respond($s,400,'text/plain','Anahtar veya onay eksik') unless ($f{key}//'')=~/^[A-Za-z0-9_-]{8,128}$/&&($f{confirm}//'') eq 'yes';$MESSAGE='YouTube’a program aktarımı başlatıldı; Studio’dan doğrula.';return respond($s,409,'text/plain','İlk güncellemede arşivi yeniden hazırla') if ($f{mode}//'hourly') ne 'archive'&&!-s 'archive-parts.json';begin_stream($f{key},($f{mode}//'hourly'),($f{stop24}//'') eq 'yes')}
 elsif($path eq '/stop'){stop_child()}
 elsif($path eq '/quit'){return respond($s,409,'text/plain','Önce aktarımı durdur') if $PID;$QUIT=1;return respond($s,200,'text/plain; charset=utf-8','KayalıCast yayın motoru kapatıldı.')}
 else{return respond($s,404,'text/plain','Bulunamadı')}
 respond($s,303,'text/plain','', '/');
}
# Testable offline media build. This option never contacts YouTube.
if(($ARGV[0]//'') eq '--render-local'){load_manifest('programmes.json');my $ff=find_ffmpeg();for my $a (@CLIPS,$LOGO){die "Invalid local asset\n" unless digestfile("$BASE/$a->[0]") eq $a->[1]}render_master($ff,($ARGV[1]//'')=~/^[1-9][0-9]?$/?$ARGV[1]:undef);exit 0}
if(($ARGV[0]//'') eq '--hourly-stream'){my $key=delete $ENV{KS_LOCAL_STREAM_KEY};die 'Geçersiz yayın anahtarı' unless defined($key)&&$key=~/^[A-Za-z0-9_-]{8,128}$/;my $ff=find_ffmpeg();my @tls=stream_tls_args($ff);hourly_stream_worker($ff,$PROGRESS,"rtmps://a.rtmps.youtube.com:443/live2/$key",'',($ARGV[1]//'') eq '86400'?86400:0,0,\@tls);exit 0}
if(($ARGV[0]//'') eq '--hourly-local-update'){hourly_update_once(find_ffmpeg(),hourly_bytes('test-feed.json'));exit 0}
if(($ARGV[0]//'') eq '--hourly-local-test'){my $ff=find_ffmpeg();my $raw=hourly_bytes('test-feed.json');hourly_update_once($ff,$raw);hourly_stream_worker($ff,$PROGRESS,'test-stream.flv','',0+($ARGV[1]||45),$ENV{KS_TEST_REALTIME}?2:1);exit 0}
my $server=IO::Socket::INET->new(LocalAddr=>'127.0.0.1',LocalPort=>$PORT,Listen=>8,ReuseAddr=>1,Proto=>'tcp') or die "Yerel panel portu kullanılıyor\n";
my $sel=IO::Select->new($server);$SIG{TERM}=sub{stop_child();$QUIT=1};$SIG{INT}=$SIG{TERM};$SIG{PIPE}='IGNORE';
while(!$QUIT){refresh();if($sel->can_read(1)){my $s=$server->accept();if($s){eval{serve($s)};close $s}}}
stop_child();close $server;
