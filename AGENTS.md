<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- World collision is 3D (Box.y0 + h, spatial hash, groundAt for floors/stairs) so multi-storey buildings are walkable; why: climbable city.
- Bot occupancy and consumable state live on runtime entities and bot records; why: AI, player controls, and rendering must share one authoritative state.
- Keep ocean textures and animation in a naval-only visual component, disposing generated maps on unmount; why: water detail must not alter collision or the city map.
