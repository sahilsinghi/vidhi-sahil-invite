/* Kindly RSVP: contact block (owner's latest image). Mounts into <section id="rsvp">.
   Real HTML text only. No motion, no timers. */
(function(){
  // data-todo: confirm RSVP contact. The name and number live ONLY here, in one place.
  var CONTACT = {
    name: 'Jaipurya Events',
    phone: '9500944073',            // as shown
    tel: '+919500944073'            // dialled (assumes India +91; confirm)
  };

  // letters become inline spans so they can rise in turn; the text itself is unchanged (spaces stay real spaces)
  function letters(t){
    return t.split('').map(function (c) { return c === ' ' ? ' ' : '<span>' + c + '</span>'; }).join('');
  }

  function mount(el){
    el.classList.add('rsvp-sec');
    el.innerHTML =
      '<div class="rsvp-art" aria-hidden="true" data-reveal="fade" style="--rt:1.6s"></div>' +
      '<div class="rsvp-in">' +
        '<h2 class="rsvp-h" data-sfx="slide-l" data-reveal="stagger" style="--rd:.35s">' + letters('Kindly RSVP') + '</h2>' +
        '<p class="rsvp-line" data-sfx="slide-r" data-reveal="words" style="--rd:.95s">We can\'t wait to celebrate by the sea</p>' +
        '<div class="rsvp-wavew" aria-hidden="true" data-parallax="0.1"><div class="rsvp-wave" data-reveal="draw" style="--rd:1.3s;--rt:1.8s"></div></div>' +
        '<div class="rsvp-contact" data-todo="confirm RSVP contact" data-reveal style="--rd:1.7s">' +
          '<p class="rsvp-name">' + CONTACT.name + '</p>' +
          '<p class="rsvp-num"><a href="tel:' + CONTACT.tel + '" aria-label="Call ' + CONTACT.name + ' on ' + CONTACT.phone + '">' + '<span class="rsvp-ph">' + CONTACT.phone + '</span></a></p>' +
        '</div>' +
      '</div>';
    // the looping wave only runs while it is on screen
    var wave = el.querySelector('.rsvp-wave');
    if (wave && 'IntersectionObserver' in window) {
      wave.classList.add('off');
      new IntersectionObserver(function (en) { wave.classList.toggle('off', !en[en.length - 1].isIntersecting); }).observe(wave);
    }
  }

  VWS.register('rsvp', { mount: mount });
})();
