import DoodleKid from './DoodleKid.jsx'

// The Doodle Kid's classmate: long curls under a headband, round glasses, a
// hoodie, and a skirt over leggings. The same drawing and the same sixteen
// activities with her own hair, outfit and colours; every Doodle Kid prop works.
export default function DoodleGirl(props) {
  return (
    <DoodleKid
      hair="long" // 'short' | 'long' | 'puffs'
      outfit="skirt" // 'jeans' | 'skirt'
      headband
      lashes
      colorA="#ffd36e"
      colorB="#ff8fa3"
      colorC="#a86bf0"
      skinColor="#e0a67c"
      hairColor="#3a1f1a"
      curlColor="#84503f"
      glassesColor="#7a2f5c"
      trouserColor="#3b3558"
      skirtColor="#5b7be0"
      bandColor="#ffd36e"
      shoeColor="#fff4f0"
      {...props}
    />
  )
}
