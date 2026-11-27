<?php
include($_SERVER['DOCUMENT_ROOT'].'/arcade/head.php');
?>

<title>Fireworks

<?php
include($_SERVER['DOCUMENT_ROOT'].'/arcade/titlebody.php');
?>

<h1>Fireworks</h1>

<?php
include($_SERVER['DOCUMENT_ROOT'].'/arcade/belowheading.php');
?>

<?php if ( true ) : ?>
<iframe src="html5/index.html" width="640" height="480" title="Fireworks"
        style="border:0; display:block; max-width:100%; aspect-ratio:4/3; height:auto; background:#000;"
        allow="autoplay; fullscreen"></iframe>
<?php else: ?>
<object classid="clsid:D27CDB6E-AE6D-11cf-96B8-444553540000"
        codebase="http://download.macromedia.com/pub/shockwave/cabs/flash/swflash.cab#version=5,0,0,0"
		width="640" height="480">

	<param name="movie" value="fireworks.swf">

	<embed src="fireworks.swf"
	       width="640"
		   height="480"
		   pluginspage="http://www.macromedia.com/shockwave/download/index.cgi?P1_Prod_Version=ShockwaveFlash"
		   type="application/x-shockwave-flash"></embed>

</object>
<?php endif; ?>

<?php
include($_SERVER['DOCUMENT_ROOT'].'/arcade/belowgame.php');
?>

<h2>Instructions &amp; Controls: </h2>

<p>Use the mouse to shoot the fireworks, B for background change, and 1-7 for different types. </p>

<h2>Author Info: </h2> JGOware



<?php
include($_SERVER['DOCUMENT_ROOT'].'/arcade/footer.php');
?>
