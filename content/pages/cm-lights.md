---
title: Connection Machine LED patterns
description: The CM-2 and CM-5 LED patterns, generated live
css: cm-leds.css
---

This is a simple widget that attempts to recreate the LED patterns of the Connection Machines CM-2 and CM-5, supercomputers built by Thinking Machines Corporation. The CM-1 and CM-2 had one red LED per chip of 16 processors <span class="cr">[<a href="#ref-1">1</a>]</span>. When idle, they ran a mode called "random and pleasing". The CM-5's LED panels had the same mode, run by a microcontroller on each panel. On the CM-2, every LED is a coin flip redrawn every 40 ms <span class="cr">[<a href="#ref-3">3</a>]</span>, so half are lit <span class="cr">[<a href="#ref-2">2</a>]</span>. On the CM-5, every panel runs the same 16-bit linear-feedback shift register (LFSR), a pseudo-random bit generator, so all show one pattern with a quarter of the LEDs lit <span class="cr">[<a href="#ref-4">4</a>, <a href="#ref-6">6</a>]</span>; every 200 ms, "random and pleasing" redraws it and "interleaved" shifts bands of four rows in alternating directions <span class="cr">[<a href="#ref-4">4</a>, <a href="#ref-5">5</a>]</span>.

<figure class="cm-widget">
<div class="widget cm-leds" data-machine="cm2"><p>The animation needs JavaScript.</p></div>
<div class="cm-ctl"></div>
</figure>

## References

<ol class="refs">
<li id="ref-1">Thinking Machines Corporation, <a href="https://people.csail.mit.edu/bradley/cm5docs/nov06/ConnectionMachineModelCM-2TechnicalSummary.pdf">Connection Machine Model CM-2 technical summary</a>, version 6.0, p. 77 (1990).</li>
<li id="ref-2">D. Aronson, quoted in T. Hudson, <a href="https://trmm.net/CM-2_references">CM-2 references</a> (2020).</li>
<li id="ref-3">Thinking Machines Corporation, <a href="https://www.youtube.com/watch?v=BVtHh9JoS3s&amp;t=441s">Introduction to data parallel supercomputing</a>, film, at 7:21 (1988).</li>
<li id="ref-4">Jim, the panels' designer, in the comments of W. Dillon, <a href="https://housedillon.com/projects/CM-5_LED_Panels/resurrected-led-panels/">Resurrected LED panels</a> (2016).</li>
<li id="ref-5">D. R. G. (iskunk), <a href="https://pastebin.com/1Rp6YTvJ">CM-5 LED panel emulator</a>, revision 6, public domain (2016).</li>
<li id="ref-6">W. Dillon, <a href="https://housedillon.com/projects/CM-5_LED_Panels/resurrected-led-panels/">Resurrected LED panels</a>, with photographs of four panels stacked (2011).</li>
<li id="ref-7">T. Trower, NASA Ames Research Center, photograph of the NAS CM-5 (1993), in B. C. Kuszmaul, <a href="https://people.csail.mit.edu/bradley/cm5/">Gallery of Connection Machine CM-5 images</a>.</li>
<li id="ref-8">Thinking Machines Corporation, <a href="https://people.csail.mit.edu/bradley/cm5docs/nov06/CM-5SitePreparationGuide.pdf">CM-5 site preparation guide</a>, figures 7 to 9 and 13 (1992).</li>
</ol>

<script src="/js/widgets/cmleds.js" defer></script>
